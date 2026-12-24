"""Continuous Talk host contracts: no real provider, GitHub or network is contacted."""
import asyncio
import json
import uuid
import unittest
from types import SimpleNamespace
from unittest.mock import patch, AsyncMock

from plugin import continuous_talk as talk, chats, outbox, store, sessions, research
from plugin.tests._helpers import temp_hermes_home, wire, route, RouteAdapter


class ContinuousTalkTest(unittest.TestCase):
    def setUp(self):
        self.home = temp_hermes_home(self)
        self.path = store.db_path(self.home)
        self.call_id = str(uuid.uuid4())
        self.bot = "host:https://example.invalid"
        self.call = talk.open_call(self.path, self.bot, self.call_id)
        self.session = self.call["session_id"]
        self.patch = patch.object(talk.outbox, "watch")
        self.watch = self.patch.start()
        self.addCleanup(self.patch.stop)
        self.addCleanup(patch.stopall)
        patch.object(talk.link, "profile_name", return_value="default").start()
        patch.object(talk.link, "authorization", return_value="Bearer synthetic").start()

    def test_chat_creation_idempotent_and_work_outlives_call(self):
        self.assertEqual(talk.open_call(self.path, self.bot, self.call_id), self.call)
        args = {"action":"start_chat","title":"Plan a launch","message":"Summarize launch ideas"}
        item = talk.dispatch(self.path,self.session,args)["work"][0]
        self.assertEqual(item["status"],"queued")
        self.assertEqual(talk.dispatch(self.path,self.session,args)["work"][0]["id"],item["id"])
        self.assertEqual(len(outbox.read(self.path,item["session_id"])["items"]),1)
        self.assertEqual(chats.one(self.path,item["id"])["value"]["title"],"Plan a launch")
        self.assertEqual(chats.one(self.path,item["id"])["value"]["profileId"],self.bot)
        talk.end_call(self.path,self.session)
        self.assertEqual(len(outbox.read(self.path,item["session_id"])["items"]),1)
        with self.assertRaises(talk.TalkError):
            talk.dispatch(self.path,self.session,{"action":"start_chat","message":"Another task"})

    def test_code_job_uses_workspace_accept_edits_and_real_queue(self):
        with patch.object(sessions,"projects",return_value={"p1":SimpleNamespace(name="Project",archived=False)}), \
             patch.object(sessions,"ensure",return_value={"path":"/tmp/example-worktree"}) as ensure, \
             patch.object(sessions,"apply_cwd") as cwd, \
             patch.object(talk.prompt_builder,"run_instructions",return_value="Project prompt"):
            self.assertEqual(talk.dispatch(self.path,self.session,{"action":"projects"})["projects"],[{"id":"p1","name":"Project"}])
            result=talk.dispatch(self.path,self.session,{"action":"start_code","project_id":"p1","message":"Improve the card"})["work"][0]
            self.assertEqual(ensure.call_args.args[-1],"accept_edits")
            cwd.assert_called_once_with(result["session_id"],"/tmp/example-worktree")
            chat=chats.one(self.path,result["id"])["value"]
            self.assertEqual((chat["projectId"],chat["mode"]),("p1","accept_edits"))
            self.assertEqual(outbox.read(self.path,result["session_id"])["items"][0]["text"],"Improve the card")

    def test_research_creates_native_mission_without_bypassing_brief(self):
        with patch.object(research,"available",return_value=None),patch.object(research,"spawn") as spawn:
            found=talk.dispatch(self.path,self.session,{"action":"start_research","research_type":"compare","message":"Compare two libraries"})["work"][0]
            self.assertEqual(research.mission(self.path,found["id"])["stage"],"brief")
            spawn.assert_called_once()
            self.assertRaises(talk.TalkError,talk.dispatch,self.path,self.session,{"action":"follow_up","work_id":found["id"],"message":"Skip approval"})

    def test_followup_bound_to_owned_work_and_status_truthful(self):
        row=talk.dispatch(self.path,self.session,{"action":"start_chat","message":"Write a report"})["work"][0]
        self.assertRaises(talk.TalkError,talk.dispatch,self.path,self.session,{"action":"follow_up","work_id":"another-session","message":"Do something"})
        talk.dispatch(self.path,self.session,{"action":"follow_up","work_id":row["id"],"message":"Make it short"})
        self.assertEqual(len(outbox.read(self.path,row["session_id"])["items"]),2)
        with patch.object(talk,"_adapter",SimpleNamespace(_run_statuses={"r":{"session_id":row["session_id"],"status":"waiting_for_approval","created_at":1,"approval":{"command":"test"}}})):
            self.assertEqual(talk.work(self.path,self.session)[0]["status"],"needs_you")

    def test_routes_are_profile_authenticated_and_turns_are_bound(self):
        adapter = RouteAdapter()
        app = wire(self, adapter)
        prefix = "/api/plugins/gots/continuous-talk"
        status = route(app, prefix + "/status", "GET")
        turn = route(app, prefix + "/{session}/turn", "POST")
        request = SimpleNamespace(match_info={"session": self.session}, headers={"Authorization":"Bearer synthetic"},
                                  json=AsyncMock(return_value={"text":"Start work","request_id":str(uuid.uuid4())}))
        adapter.denied = {"status":401}
        self.assertEqual(asyncio.run(status(request)),adapter.denied)
        self.assertEqual(asyncio.run(turn(request)),adapter.denied)
        adapter.denied = None
        with patch.object(talk.outbox,"post",AsyncMock(return_value={"run_id":"exact-run"})) as post:
            response = asyncio.run(turn(request))
            self.assertEqual(response["status"],202)
            self.assertEqual(response["payload"]["run_id"],"exact-run")
            body=post.await_args.args[3]
            self.assertEqual(body["session_id"],self.session)
            self.assertIn("talk_work",body["instructions"])
            self.assertIn("Start work",body["input"][0]["content"])
            request.match_info={"session":"gots-unrelated"}
            self.assertEqual(asyncio.run(turn(request))["status"],400)
            self.assertEqual(post.await_count,1)

    def test_tool_refuses_unrelated_or_ended_session(self):
        with patch.object(talk,"current_path",return_value=self.path):
            self.assertIn("error",json.loads(talk.handle({"action":"projects"},session_id="gots-unrelated")))
            talk.end_call(self.path,self.session)
            self.assertIn("error",json.loads(talk.handle({"action":"projects"},session_id=self.session)))


if __name__=="__main__":
    unittest.main()
