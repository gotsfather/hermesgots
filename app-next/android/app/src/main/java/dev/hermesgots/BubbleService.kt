package dev.hermesgots

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.DisplayMetrics
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.animation.AccelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.Semaphore
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * The Bubble itself: a mark that stays on the screen while another app is in front, a take's
 * microphone, and the one place on the phone where a take can start without Gots being open. The
 * notification is the price of a microphone Android hands over on a tap (ADR 0104).
 */
class BubbleService : Service() {

    private lateinit var windows: WindowManager
    private val ui = Handler(Looper.getMainLooper())
    private val uploads = Executors.newSingleThreadExecutor()
    private val pieces = AtomicInteger(0)

    /** How many Pieces may be on their way at once: a stalled host must not become a held minute. */
    private val inFlight = Semaphore(PIECES_IN_FLIGHT)

    private var bubble: BubbleView? = null
    private var params: WindowManager.LayoutParams? = null
    private var binView: Bin? = null
    private var tipView: BubbleTipView? = null
    private var tipParams: WindowManager.LayoutParams? = null
    private var recorder: BubbleRecorder? = null
    private var net: BubbleNet? = null

    /** Whether the current take is transcribed on the phone instead of uploaded. */
    @Volatile private var local = false
    private val localPieces = mutableListOf<Pair<ByteArray, Int>>()

    /** Whether this service instance holds the microphone foreground service type. */
    @Volatile private var micReady = false

    /**
     * What a take is doing, written from the upload thread as well as this one: the fields below are
     * the service's whole state, and a stale read decides whether the mark is on screen.
     */
    @Volatile private var take: String? = null
    @Volatile private var phase = BubbleView.Face.Idle

    @Volatile private var failure: String? = null

    private var downX = 0f
    private var downY = 0f
    private var fromX = 0
    private var fromY = 0
    private var dragging = false

    /** Whether the phone's keyboard is on screen, as the accessibility service last reported it. */
    private var keyboardUp = false

    /** Whether the mark is drawn: what a change of it starts the grow in or the shrink out. */
    private var shown = false

    /**
     * The edge the mark is docked to, and how far down the room it may stand, as the choices they are
     * rather than as the window's pixels: a screen that changes shape moves no pixel the window holds,
     * so what the mark is docked to has to be kept beside them (see [reflow]).
     */
    private var dockedRight = BubbleConfig.Dock().right
    private var downShare = BubbleConfig.Dock().share

    /** The density the mark's face was measured at, so a screen that rescaled itself gets a new face. */
    private var builtDensity = 0f

    /** The size Settings' Resize gave the mark when it was built: another one builds it again. */
    private var builtSize = 1f

    /**
     * When the mark may go with the keyboard down: the grace after a take ends, or the longer stay
     * after something went wrong. One deadline, because both answer the same question.
     */
    @Volatile private var holdUntil = 0L

    private val revise = Runnable { apply() }

    /** Returns the mark to rest a moment after the words landed, so the coin's smile is seen. */
    private val settle = Runnable {
        if (phase == BubbleView.Face.Done) {
            phase = BubbleView.Face.Idle
            render()
            apply()
        }
    }

    /** A take that runs into its cap is stopped rather than left to grow a queue. */
    private val halt = Runnable {
        if (phase == BubbleView.Face.Recording) {
            toast("A take stops at ten minutes.")
            stopTake()
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    /** A short phone frees the on-device models a take left loaded before it kills the Bubble. */
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        LocalSttEngine.onTrim(level)
    }

    override fun onCreate() {
        super.onCreate()
        running = this
        windows = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        channel()
        val saved = BubbleConfig.dock(this)
        dockedRight = saved.right
        downShare = saved.share
    }

    /**
     * A phone that changes shape under the mark — a foldable opened, or a rotation — gives the window
     * the same pixel offset it had, so the mark is put back on the edge it was docked to rather than
     * left standing in the middle of the room it now has.
     */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        ui.post { reflow() }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = when (intent?.action) {
            ACTION_STOP -> BubbleRules.Action.Stop
            ACTION_REFRESH -> BubbleRules.Action.Refresh
            ACTION_BOOT -> BubbleRules.Action.Boot
            else -> BubbleRules.Action.Start
        }
        if (action == BubbleRules.Action.Stop) {
            // Turned off from the notification or the app: the switch has to follow the service.
            BubbleConfig.setEnabled(this, false)
            stopSelf()
            return START_NOT_STICKY
        }
        // A boot or recovery start runs only for a user who left the Bubble on.
        if (action == BubbleRules.Action.Boot && !BubbleConfig.enabled(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        val plan = BubbleRules.plan(action)
        if (!open(plan.microphone)) {
            // A refused start is not the user turning the Bubble off; the next grant or open retries.
            stopSelf()
            return START_NOT_STICKY
        }
        if (plan.draw) render()
        if (plan.announce) announce()
        if (plan.watch) {
            ui.removeCallbacks(watch)
            ui.postDelayed(watch, WATCH_MS)
        }
        // Every start reads the phone's keyboard itself: a refresh or rebind has no new event to wait for.
        if (plan.syncKeyboard) ui.post { syncNow() }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        ui.removeCallbacksAndMessages(null)
        if (running === this) running = null
        hideBin()
        removeMark()
        abandon("teardown", queued = true)
        Thread({ LocalSttEngine.close() }, "gots-bubble-stt-close").start()
        Thread({ LocalSmartEngine.close() }, "gots-bubble-smart-close").start()
        uploads.shutdown()
        super.onDestroy()
    }

    /**
     * The Bubble cannot draw without the draw-over grant or type without the accessibility service.
     * The mark follows the phone's current grants and keyboard; a transient refusal stops drawing it
     * but never clears the user's saved On choice or stops the service on its own.
     */
    private val watch = object : Runnable {
        override fun run() {
            syncNow()
            ui.postDelayed(this, WATCH_MS)
        }
    }

    /** Reads the grants and the keyboard now, adds the mark back if it is missing, and applies both. */
    private fun syncNow() {
        if (!Settings.canDrawOverlays(this)) {
            removeMark()
            return
        }
        if (bubble == null) {
            add()
            render()
        }
        keyboardUp = GotsAccessibilityService.live?.keyboardUp() == true
        apply()
    }

    /**
     * The mark is only there while the keyboard is up, which is the state a person dictates in: a take
     * and the five seconds after it are the exception, because the keyboard can be dismissed
     * mid-take and a mark that vanished then would take the way to stop the take with it. The grace is
     * counted from the take's end, not from the keyboard's.
     */
    private fun apply() {
        ui.removeCallbacks(revise)
        val now = System.currentTimeMillis()
        val holding = phase != BubbleView.Face.Idle || now < holdUntil
        bubble?.let { arrive(it, keyboardUp || holding) }
        syncTip()
        if (keyboardUp || phase != BubbleView.Face.Idle) return
        if (holdUntil > now) ui.postDelayed(revise, holdUntil - now + 50)
    }

    /**
     * The one-time tip beside the mark: shown while the mark rests on screen the first time, never
     * again. It leaves with the mark, with a take, or with a drag.
     */
    private fun syncTip() {
        if (!shown || phase != BubbleView.Face.Idle || dragging || BubbleConfig.tipSeen(this)) {
            hideTip()
            return
        }
        if (tipView != null) return
        val view = BubbleTipView(this)
        val free = View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
        view.measure(free, free)
        val layout = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
        }
        val added = runCatching { windows.addView(view, layout) }
        if (added.isFailure) return
        tipView = view
        tipParams = layout
        placeTip()
        BubbleConfig.setTipSeen(this)
    }

    /** Puts the tip beside the mark, on the room's side of it: the pill is not there at rest. */
    private fun placeTip() {
        val view = tipView ?: return
        val layout = tipParams ?: return
        val mark = params ?: return
        val screen = metrics()
        val width = if (view.measuredWidth > 0) view.measuredWidth else px(TIP_WIDTH_DP)
        val gap = px(TIP_GAP_DP)
        layout.x = if (dockedRight) {
            (mark.x - gap - width).coerceAtLeast(0)
        } else {
            (mark.x + mark.width + gap).coerceAtMost((screen.widthPixels - width).coerceAtLeast(0))
        }
        layout.y = (mark.y - px(TIP_TOP_DP)).coerceAtLeast(0)
        runCatching { windows.updateViewLayout(view, layout) }
    }

    private fun hideTip() {
        tipView?.let { runCatching { windows.removeView(it) } }
        tipView = null
        tipParams = null
    }

    /**
     * The mark arriving and leaving: it grows out of the edge it is docked to and shrinks back into it,
     * so a mark that comes with the keyboard reads as the same control each time rather than a new one
     * appearing — and a mark that goes says so on its way out. The phone's own animation scale still
     * applies: a phone set to no animations plays this as a jump, as it does everything else.
     */
    private fun arrive(view: View, wanted: Boolean) {
        // One arrival per change: `apply` is called on every keyboard report and every take's step, and
        // a mark that restarted its grow on each would never finish one.
        if (wanted == shown) return
        shown = wanted
        // A hide still running when the mark is wanted again is a frame of a mark that is leaving.
        view.animate().cancel()
        pivot(view)
        if (wanted) {
            view.alpha = 0f
            view.scaleX = SHRUNK
            view.scaleY = SHRUNK
            view.visibility = View.VISIBLE
            view.animate()
                .alpha(1f)
                .scaleX(1f)
                .scaleY(1f)
                .setDuration(ENTER_MS)
                .setInterpolator(DecelerateInterpolator())
                .start()
            return
        }
        view.animate()
            .alpha(0f)
            .scaleX(SHRUNK)
            .scaleY(SHRUNK)
            .setDuration(EXIT_MS)
            .setInterpolator(AccelerateInterpolator())
            // Only where nothing has brought it back since: a second `apply` cancels this one.
            .withEndAction { if (!shown) view.visibility = View.GONE }
            .start()
    }

    /** Scaling from the edge the mark is docked to, so it grows out of the glass rather than in place. */
    private fun pivot(view: View) {
        // Unmeasured on the first frame, where the view's own centre is the pivot anyway.
        if (view.width <= 0) return
        view.pivotX = if (dockedRight) view.width.toFloat() else 0f
        view.pivotY = view.height / 2f
    }

    private fun onKeyboard(up: Boolean) {
        ui.post {
            if (keyboardUp == up) return@post
            keyboardUp = up
            apply()
        }
    }

    /** The phone's accessibility service came or went: sync the mark without clearing the switch. */
    private fun onAccessibility(connected: Boolean) {
        ui.post {
            if (connected) {
                syncNow()
            } else {
                keyboardUp = false
                apply()
            }
        }
    }

    /**
     * The window and the foreground service: the draw-over grant is checked here, and the microphone
     * is the plugin's to check before it starts anything (`BubblePlugin.enable`), because a service
     * cannot ask for it.
     *
     * The idle Bubble starts as `specialUse`, the only type Android lets a background or boot start
     * create. The microphone type is added only for a visible start or a bubble tap, because Android
     * 14 and newer refuse a microphone foreground service created from the background.
     */
    private fun open(useMic: Boolean): Boolean {
        if (!Settings.canDrawOverlays(this)) return false
        return try {
            promote(useMic)
            micReady = useMic
            if (bubble == null) add()
            true
        } catch (error: Exception) {
            if (useMic) {
                // A phone that refuses the microphone from here still gets the window and the mark.
                if (runCatching {
                        promote(false)
                        micReady = false
                        if (bubble == null) add()
                    }.isSuccess
                ) return true
            }
            // Said, not swallowed: the notification says why the Bubble did not come up.
            toast("The Bubble couldn't start: ${error.message ?: "unknown"}.")
            false
        }
    }

    private fun promote(useMic: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val types = when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ->
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                        (if (useMic) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0)
                useMic -> ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                else -> 0
            }
            if (types != 0) startForeground(NOTICE, notice(), types) else startForeground(NOTICE, notice())
        } else {
            startForeground(NOTICE, notice())
        }
    }

    /** Adds the microphone type while the user is tapping the Bubble; false when the phone refuses it. */
    private fun addMicType(): Boolean {
        if (micReady) return true
        return try {
            promote(true)
            micReady = true
            true
        } catch (_: Exception) {
            micReady = false
            runCatching { promote(false) }
            false
        }
    }

    private fun add() {
        val screen = metrics()
        builtSize = BubbleConfig.frame(this).size
        val layout = WindowManager.LayoutParams(
            widthOf(phase),
            mark(),
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            // Docked where a thumb reaches and where the app underneath still reads around it: the
            // same gap the mark keeps when a drag snaps it back to this edge.
            dock(this, screen)
        }
        val view = BubbleView(this, builtSize).apply {
            onCancel = { cancel() }
            onDone = { stopTake() }
            setOnTouchListener(drag(layout))
            // `apply` brings the mark in, so one that is not wanted never shows for a frame first.
            visibility = View.GONE
        }
        runCatching { windows.addView(view, layout) }.onFailure { return }
        bubble = view
        params = layout
        shown = false
        builtDensity = screen.density
    }

    /** The overlay type this phone understands: the API 26 one where it exists, the old one below. */
    private fun overlayType() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_PHONE
    }

    /**
     * A drag moves the mark and a tap starts or ends a take: one gesture has to do both, so the tap
     * only counts when the finger stayed inside the touch slop the whole time. A drag that ends on the
     * bin turns the Bubble off.
     */
    private fun drag(layout: WindowManager.LayoutParams) = View.OnTouchListener { _, event ->
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = event.rawX
                downY = event.rawY
                fromX = layout.x
                fromY = layout.y
                dragging = false
                true
            }

            MotionEvent.ACTION_MOVE -> {
                val dx = event.rawX - downX
                val dy = event.rawY - downY
                val slop = ViewConfiguration.get(this).scaledTouchSlop
                if (!dragging && (abs(dx) > slop || abs(dy) > slop)) {
                    dragging = true
                    hideTip()
                    showBin()
                }
                if (dragging) {
                    layout.x = (fromX + dx).toInt()
                    layout.y = (fromY + dy).toInt()
                    push(layout)
                    placeTip()
                    // The bin says it will take the mark: the two circles overlapping is the drop.
                    binView?.over(over(layout))
                }
                true
            }

            MotionEvent.ACTION_UP -> {
                val onBin = dragging && over(layout)
                hideBin()
                if (onBin) {
                    dragging = false
                    turnOff()
                } else if (dragging) {
                    dragging = false
                    snap(layout)
                } else {
                    dragging = false
                    tap()
                }
                true
            }

            MotionEvent.ACTION_CANCEL -> {
                dragging = false
                hideBin()
                reflow()
                true
            }

            else -> false
        }
    }

    /** Where a dragged mark is dropped to switch the Bubble off: bottom centre, clear of the keys. */
    private fun binRect(): Rect {
        val screen = metrics()
        val size = px(BIN_DP)
        val left = (screen.widthPixels - size) / 2
        val top = screen.heightPixels - px(BIN_FOOT_DP) - size
        return Rect(left, top, left + size, top + size)
    }

    /** The mark itself over the bin, which is what the red and the drop both mean. */
    private fun over(layout: WindowManager.LayoutParams) =
        Rect.intersects(binRect(), Rect(layout.x, layout.y, layout.x + layout.width, layout.y + layout.height))

    private fun showBin() {
        if (binView != null) return
        val rect = binRect()
        val layout = WindowManager.LayoutParams(
            rect.width(),
            rect.height(),
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = rect.left
            y = rect.top
        }
        val view = Bin(this)
        runCatching { windows.addView(view, layout) }.onFailure { return }
        binView = view
    }

    private fun hideBin() {
        binView?.let { runCatching { windows.removeView(it) } }
        binView = null
    }

    /** Dropped on the bin: the Bubble goes off, and only the switch in the app brings it back. */
    private fun turnOff() {
        abandon("off")
        forget()
        BubbleConfig.setEnabled(this, false)
        toast(BubbleText.TURNED_OFF)
        stopSelf()
    }

    private fun snap(layout: WindowManager.LayoutParams) {
        val screen = metrics()
        // The edge gap is the same one the mark is given when it first appears, on either side, so a
        // drag never leaves it sitting closer to the glass than a restart would. Which side it was
        // dropped on and how far down the screen are kept, because the room it was dropped in can
        // change shape under it ([reflow]).
        dockedRight = layout.x + layout.width / 2 >= screen.widthPixels / 2
        downShare = ((layout.y - px(SNAP_TOP_DP)).toFloat() / roomY(screen)).coerceIn(0f, 1f)
        BubbleConfig.saveDock(this, BubbleConfig.Dock(dockedRight, downShare))
        dock(layout, screen)
        push(layout)
    }

    private fun tap() {
        // The grants can go while the mark is on screen; a tap is the last moment to notice.
        if (!Settings.canDrawOverlays(this)) return
        if (!GotsAccessibilityService.connected()) return fail(BubbleText.NO_TYPING)
        when (phase) {
            BubbleView.Face.Recording -> stopTake()
            // The wait is out of our hands and not out of the user's: the same tap gives the take back.
            BubbleView.Face.Waiting -> cancel()
            BubbleView.Face.Idle, BubbleView.Face.Done -> start()
        }
    }

    /**
     * A take does not need a field to start, only somewhere to land: the phone's focused field is read
     * at the end, and a take whose words find none is kept for the app rather than refused up front.
     */
    private fun start() {
        hideTip()
        ui.removeCallbacks(settle)
        val useLocal = BubbleConfig.localTranscription(this)
        val chosen = BubbleConfig.bot(this)
        if (!useLocal && chosen == null) return fail(BubbleText.NO_BOT)
        if (!GotsAccessibilityService.connected()) return fail(BubbleText.NO_TYPING)
        // Revoked between the switch and the tap: a foreground service of this type does not need it
        // to be running, and the recorder's own construction would throw.
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return fail("Allow the microphone first.")
        }
        // A service restored at boot starts as specialUse; the tap is the visible user action that adds
        // the microphone type back on phones that refuse it from the background.
        if (BubbleRules.takeNeedsMicrophone(micReady) && !addMicType()) {
            return fail("Open Gots once to turn the microphone on.")
        }
        val current = UUID.randomUUID().toString()
        if (useLocal) {
            LocalSttEngine.ready(this).onFailure { error ->
                return fail(error.message ?: "Download the transcription model first.")
            }
        }
        val client = chosen?.let { BubbleNet(it) }
        local = useLocal
        synchronized(localPieces) { localPieces.clear() }
        // A local model, loaded before the first Piece: on its own thread, because a slow loader must
        // not hold the Piece that is already on its way.
        if (!useLocal && client != null && chosen?.cloud == false) {
            Thread({ client.warm() }, "gots-bubble-warm").start()
        }
        net = client
        take = current
        failure = null
        holdUntil = 0
        pieces.set(0)
        val recorder = BubbleRecorder(
            onPiece = { wav, ms -> cut(client, current, useLocal, wav, ms) },
            onLevel = { loudness -> ui.post { bubble?.level(loudness) } },
            onError = { message ->
                // The recorder has stopped reading, so it has to be released like any other take's:
                // `abandon` clears both fields and stops it on a thread that can join its own.
                forget()
                abandon("error")
                fail(message)
            },
        )
        if (!recorder.start()) {
            // The recorder has said why; what it cannot do is unset the take it never heard, and a
            // take with no microphone behind it is one nothing can end.
            forget()
            return
        }
        this.recorder = recorder
        phase = BubbleView.Face.Recording
        render()
        apply()
        keepAwake(true)
        ui.postDelayed(halt, MAX_TAKE_MS)
    }

    /**
     * A Piece is uploaded while the user is still talking, and at most [PIECES_IN_FLIGHT] of them are
     * ever in hand: a host that takes half a minute per Piece would otherwise let a queue grow into
     * megabytes of audio nobody is waiting for.
     */
    private fun cut(client: BubbleNet?, id: String, useLocal: Boolean, wav: ByteArray, ms: Int) {
        if (useLocal) {
            // A Piece flushed after a cancel or a new take belongs to no take: drop it.
            if (this.take != id) return
            synchronized(localPieces) { localPieces.add(wav to ms) }
            pieces.incrementAndGet()
            return
        }
        val sender = client ?: return
        if (!inFlight.tryAcquire()) {
            if (failure == null) failure = BubbleText.SLOW
            ui.post { if (phase == BubbleView.Face.Recording) stopTake() }
            return
        }
        enqueue {
            try {
                // Counted where it is accepted: a Piece the executor refused was never a Piece.
                val index = pieces.getAndIncrement()
                val problem = sender.upload(id, index, ms, wav)
                if (problem != null && failure == null) failure = problem
            } finally {
                inFlight.release()
            }
        }
    }

    /**
     * The reader joins its own thread and flushes the Piece it was in the middle of, so it is stopped
     * off the main thread: a Stop that blocks the main thread freezes the mark at best. The Confirm is
     * queued behind that flush, because the queue is single-threaded and the tail is a Piece too.
     */
    private fun stopTake() {
        val recorder = recorder ?: return
        val current = take ?: return
        val takeLocal = local
        this.recorder = null
        phase = BubbleView.Face.Waiting
        render()
        Thread(
            {
                runCatching { recorder.stop() }
                enqueue { finish(current, takeLocal) }
            },
            "gots-bubble-stop",
        ).start()
    }

    private fun finish(current: String, useLocal: Boolean) {
        ui.removeCallbacks(halt)
        if (useLocal) {
            val problem = when {
                failure != null -> "Couldn't hear that: $failure"
                pieces.get() <= 0 -> BubbleText.HEARD_NOTHING
                else -> null
            }
            if (problem != null) {
                give(current, problem, local = true)
                return
            }
            finishLocal(current)
            return
        }
        val client = net
        val problem = when {
            client == null -> BubbleText.NO_BOT
            failure != null -> "Couldn't hear that: $failure"
            pieces.get() <= 0 -> BubbleText.HEARD_NOTHING
            else -> null
        }
        if (client == null || problem != null) {
            give(current, problem ?: BubbleText.NO_BOT)
            return
        }
        client.confirm(current, pieces.get()).fold(
            { answer ->
                if (answer.text.isBlank()) {
                    give(current, BubbleText.HEARD_NOTHING)
                } else {
                    val typed = land(answer)
                    forget()
                    if (typed) done()
                }
            },
            { give(current, it.message ?: "The host didn't answer.") },
        )
    }

    /**
     * A take heard on the phone: every Piece's audio runs through the local transcription model, and
     * the joined words go straight into the cleanup model when Smart is chosen, with its reply typed
     * exactly as it came back. Nothing goes to a host model for tidying.
     */
    private fun finishLocal(current: String) {
        if (take != current) return
        val audio = synchronized(localPieces) {
            val copy = localPieces.toList()
            localPieces.clear()
            copy
        }
        val heard: String
        val ms = audio.sumOf { it.second }
        try {
            // The last take's Smart model stays only while the phone has room for both.
            LocalSttEngine.makeRoom(this)
            val texts = ArrayList<String>()
            for ((wav, _) in audio) {
                if (take != current) return
                val text = LocalSttEngine.transcribeWav(this, wav).text.trim()
                if (text.isNotEmpty()) texts.add(text)
            }
            heard = texts.joinToString(" ")
        } catch (error: Exception) {
            if (take == current) give(current, "Local transcription failed: ${error.message ?: "unknown"}", local = true)
            return
        }
        if (take != current) return
        if (heard.isBlank()) {
            give(current, BubbleText.HEARD_NOTHING, local = true)
            return
        }
        val smart = LocalModelStore.cleanup(this) == "smart"
        val cleaned = if (smart) runCatching { LocalSmartEngine.clean(this, heard) }.getOrNull() else null
        // A reply that is the words it was given is cleanup having run, not cleanup that never did:
        // the row keeps `smart` as its level and says the words did not change.
        val recorded = LocalSttModels.recordedTake(cleaned, heard)
        // Who heard the take for its History row: the phone, with the model that ran it; a Smart
        // cleanup is named on the level, so the transcription model stays the provider/model.
        val answer = BubbleNet.Answer(
            text = recorded.text,
            heard = heard,
            ms = ms,
            level = recorded.level,
            cleaned = recorded.cleaned,
            provider = "Local",
            model = LocalSttModels.model(LocalModelStore.selected(this))?.title,
        )
        val typed = land(answer)
        forget()
        if (typed) done()
    }

    /** The coin's smile once the words are in the field, for a moment before the mark rests. */
    private fun done() {
        ui.post {
            ui.removeCallbacks(settle)
            phase = BubbleView.Face.Done
            render()
            apply()
            ui.postDelayed(settle, DONE_MS)
        }
    }

    /**
     * A take the Bubble gives back: dropped on the host so the bot is free for the next one, said on
     * the phone, and the mark reset. One epilogue, because the four ways a take fails all end here.
     */
    private fun give(current: String, message: String, local: Boolean = false) {
        if (!local) net?.cancel(current)
        fail(message)
        forget()
    }

    /**
     * A finished take, twice over: its words into the field in front where there is one, and the take
     * into its bot's log either way.
     *
     * The log is the app's record of what a bot heard, and a take heard from another app's field is
     * one of them. Nothing else can write that row: the app posts a row when a take lands in its own
     * composer, which a Bubble take never touches. A botless local take types its words and leaves
     * no log row. The row goes to the log's own bot where the page named one — a take the phone heard
     * belongs to the sync server's default profile — while the words still go where the Bubble is.
     */
    private fun land(answer: BubbleNet.Answer): Boolean {
        val client = net
        val log = client?.let { BubbleNet(it.bot.logTarget()) }
        val id = UUID.randomUUID().toString()
        val landed = GotsAccessibilityService.live?.land(answer.text)
        if (landed?.landed == true) {
            // Nothing is said: the words are in the field, and the row is written behind them. On a
            // thread of its own, because a host slow to take the row must not hold the first Piece of
            // the next take — the upload queue is the take's, not the log's.
            if (log != null) {
                Thread(
                    { if (!log.record(id, answer)) keep(log.bot, id, answer) },
                    "gots-bubble-log",
                ).start()
            }
            return true
        }
        if (log != null) keep(log.bot, id, answer)
        // The phone's own reason stays in the log; the toast says what the reader can act on.
        toast(BubbleText.NOT_TYPED)
        return false
    }

    /**
     * The take is held for the page, which writes it — under this same id, so a row the host already
     * has is not written twice — the next time the app is open.
     */
    private fun keep(bot: BubbleConfig.Bot, id: String, answer: BubbleNet.Answer) {
        BubbleConfig.keep(
            this,
            BubbleConfig.Kept(
                at = System.currentTimeMillis(),
                profileId = bot.profileId,
                text = answer.text,
                heard = answer.heard,
                ms = answer.ms,
                level = answer.level,
                cleaned = answer.cleaned,
                provider = answer.provider,
                model = answer.model,
                id = id,
            ),
        )
    }

    /** A take the user abandoned: the host is told, and nothing is typed. */
    private fun cancel() {
        abandon("cancel")
        forget()
    }

    /**
     * Gives a take back: the microphone is stopped off the main thread, because joining the reader is
     * what flushes its last Piece, and the host is told to drop the take. `queued` puts that drop
     * behind the Pieces already on their way, which is what a teardown wants and a cancel does not.
     */
    private fun abandon(label: String, queued: Boolean = false) {
        val dying = recorder
        val client = net
        val current = take
        val wasLocal = local
        recorder = null
        take = null
        local = false
        synchronized(localPieces) { localPieces.clear() }
        if (dying == null && current == null) return
        // A local take never reached the host, so there is nothing there to drop.
        if (queued) {
            if (!wasLocal) current?.let { id -> client?.let { one -> enqueue { runCatching { one.cancel(id) } } } }
            Thread({ dying?.stop() }, "gots-bubble-$label").start()
            return
        }
        Thread(
            {
                runCatching { dying?.stop() }
                if (!wasLocal) current?.let { id -> client?.cancel(id) }
            },
            "gots-bubble-$label",
        ).start()
    }

    /**
     * Back to no take. Posted, because the take ends on the upload thread and every field it clears is
     * read here: the grace is a deadline the mark is drawn against.
     */
    private fun forget() {
        ui.post {
            val was = phase
            take = null
            failure = null
            local = false
            synchronized(localPieces) { localPieces.clear() }
            pieces.set(0)
            phase = BubbleView.Face.Idle
            if (was != BubbleView.Face.Idle) {
                holdUntil = maxOf(holdUntil, System.currentTimeMillis() + GRACE_MS)
            }
            ui.removeCallbacks(halt)
            keepAwake(false)
            render()
            apply()
        }
    }

    private fun render() {
        // A new size from Settings builds the mark again, but only at rest: a take's pill keeps the
        // size it started at, and the next rest draws the new one.
        if (bubble != null && phase == BubbleView.Face.Idle && !dragging &&
            BubbleConfig.frame(this).size != builtSize
        ) {
            removeMark()
            add()
            bubble?.show(phase)
            apply()
            return
        }
        bubble?.show(phase)
        resize(widthOf(phase))
    }

    /** The mark's diameter, and every face's height, at the size it was built at. */
    private fun mark() = BubbleView.markOf(this, builtSize)

    private fun widthOf(face: BubbleView.Face) = BubbleView.widthOf(this, face, builtSize)

    /**
     * Something went wrong: it is said where the phone says things — the mark is too small to read a
     * sentence — and the mark stays a while after, so the retry is a tap rather than a hunt.
     */
    private fun fail(message: String) {
        toast(message)
        ui.post {
            holdUntil = maxOf(holdUntil, System.currentTimeMillis() + LINGER_MS)
            apply()
        }
    }

    private fun toast(message: String) {
        ui.post {
            runCatching { Toast.makeText(applicationContext, message, Toast.LENGTH_LONG).show() }
        }
    }

    private fun enqueue(task: () -> Unit) {
        try {
            uploads.execute(task)
        } catch (_: RejectedExecutionException) {
            // The service is on its way out: the take it belonged to is gone with it.
        }
    }

    /** The one place the window is redrawn: a move after the mark is gone is a crash, not a no-op. */
    private fun push(layout: WindowManager.LayoutParams) {
        bubble?.let { runCatching { windows.updateViewLayout(it, layout) } }
    }

    private fun removeMark() {
        hideTip()
        bubble?.let { runCatching { windows.removeView(it) } }
        bubble = null
        params = null
        shown = false
    }

    /**
     * Puts the mark back where the screen now says it belongs: the side it was docked to, the share of
     * the height it was left at, and the same gap from the glass. A window keeps the pixel offset it
     * was given, so without this a folded phone opened to a bigger screen leaves the mark standing in
     * the middle of the room it has instead of on its edge.
     */
    private fun reflow() {
        if (bubble == null) return
        // A drag in hand owns the window until it lands, and its drop or cancellation reflows the mark:
        // moving it under the finger would jump it by however much the screen changed.
        if (dragging) return
        val screen = metrics()
        if (screen.density != builtDensity) {
            // Every part of the face is measured in dp when it is built, so a screen that changed its
            // own scale is drawn again rather than stretched by a window that outgrew it.
            removeMark()
            add()
            render()
            apply()
            return
        }
        val layout = params ?: return
        layout.width = widthOf(phase)
        layout.height = mark()
        dock(layout, screen)
        push(layout)
        placeTip()
    }

    /** Puts the window on the side it is docked to and at its place down the band. */
    private fun dock(layout: WindowManager.LayoutParams, screen: DisplayMetrics) {
        layout.x = dockX(screen, layout.width)
        layout.y = dockY(screen)
    }

    /** The mark's left edge on the side it is docked to, at the gap it keeps from the glass. */
    private fun dockX(screen: DisplayMetrics, width: Int): Int {
        val edge = px(BubbleView.EDGE_DP)
        val left = if (dockedRight) screen.widthPixels - width - edge else edge
        // A window wider than the room has no edge to stand on: it starts at the glass.
        return left.coerceIn(0, (screen.widthPixels - width).coerceAtLeast(0))
    }

    /** The room the mark may move through vertically: below the top edge, and above the bin at the foot. */
    private fun roomY(screen: DisplayMetrics) =
        (screen.heightPixels - px(SNAP_TOP_DP + BIN_FOOT_DP + BIN_DP) - mark())
            .coerceAtLeast(1)

    /** Where the mark stands down the screen: its share of that room, from the top of the band. */
    private fun dockY(screen: DisplayMetrics) =
        px(SNAP_TOP_DP) + (downShare * roomY(screen)).roundToInt()

    private fun resize(width: Int) {
        val layout = params ?: return
        if (layout.width == width && layout.height == mark()) return
        // The mark keeps the edge it is docked to: a pill on the right grows leftwards, so what
        // collapses back is the mark's own corner rather than a piece of the middle of the screen.
        layout.width = width
        layout.height = mark()
        layout.x = dockX(metrics(), width)
        push(layout)
    }

    /** A take is a minute of someone talking: the screen going dark under it would end that. */
    private fun keepAwake(on: Boolean) {
        val layout = params ?: return
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        val lit = layout.flags and flag != 0
        if (lit == on) return
        layout.flags = if (on) layout.flags or flag else layout.flags and flag.inv()
        push(layout)
    }

    private fun metrics() = resources.displayMetrics

    private fun channel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(CHANNEL, "Dictation Bubble", NotificationManager.IMPORTANCE_LOW).apply {
            description = "The Bubble stays on the screen, and this says it is running."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun notice(): Notification {
        val launch = packageManager.getLaunchIntentForPackage(packageName)
        val open = launch?.let {
            PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
        }
        val off = PendingIntent.getService(
            this,
            1,
            Intent(this, BubbleService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_bubble_mic)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(BubbleText.ready(BubbleConfig.bot(this)?.name))
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(open)
            .addAction(0, "Turn off", off)
            .build()
    }

    private fun announce() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(NOTICE, notice())
    }

    companion object {
        const val ACTION_START = "dev.hermesgots.bubble.START"
        const val ACTION_STOP = "dev.hermesgots.bubble.STOP"
        const val ACTION_REFRESH = "dev.hermesgots.bubble.REFRESH"
        const val ACTION_BOOT = "dev.hermesgots.bubble.BOOT"

        private const val CHANNEL = "bubble"
        private const val NOTICE = 4211
        /** How long the coin's done smile stays before the mark rests. */
        private const val DONE_MS = 1_600L
        /** The tip's gap from the mark and its lift above the mark's top edge. */
        private const val TIP_GAP_DP = 8
        private const val TIP_TOP_DP = 2
        private const val TIP_WIDTH_DP = 180
        /** How often the two grants are looked at while the mark is on screen. */
        private const val WATCH_MS = 1_500L
        /** How long the mark stays after a take ends, with the keyboard down. */
        private const val GRACE_MS = 5_000L
        /** How long the mark stays after something went wrong, so a retry is one tap. */
        private const val LINGER_MS = 30_000L
        /** The page's own cap on one recording, so a take cannot grow without end. */
        private const val MAX_TAKE_MS = 10 * 60 * 1000L
        private const val PIECES_IN_FLIGHT = 4
        /** How small the mark is as it arrives and leaves: a grow out of its edge, not a whole screen's. */
        private const val SHRUNK = 0.6f
        /** How long the mark takes to grow in, and to shrink back out, in ms. */
        private const val ENTER_MS = 113L
        private const val EXIT_MS = 80L
        /** The band the mark may be dropped in: clear of the top edge and of the bin at the foot. */
        private const val SNAP_TOP_DP = 24
        /** The bin the mark is dropped on: its size, and its gap from the bottom of the screen. */
        private const val BIN_DP = 56
        private const val BIN_FOOT_DP = 48

        @Volatile
        private var running: BubbleService? = null

        /** Whether a mark is on the phone at all: with none, the phone's windows are nobody's business. */
        fun watching() = running != null

        /** A keyboard opened or closed: the one thing that decides whether the mark is shown. */
        fun keyboard(up: Boolean) {
            running?.onKeyboard(up)
        }

        /** The accessibility service came or went: the mark follows it; the saved On choice does not. */
        fun accessibility(connected: Boolean) {
            running?.onAccessibility(connected)
        }

        fun start(context: Context) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, BubbleService::class.java).setAction(ACTION_START),
            )
        }

        /** Starts the Bubble without the microphone type: boot and background recovery only. */
        fun boot(context: Context) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, BubbleService::class.java).setAction(ACTION_BOOT),
            )
        }

        fun stop(context: Context) {
            context.startService(Intent(context, BubbleService::class.java).setAction(ACTION_STOP))
        }

        fun refresh(context: Context) {
            ContextCompat.startForegroundService(
                context,
                Intent(context, BubbleService::class.java).setAction(ACTION_REFRESH),
            )
        }
    }
}
