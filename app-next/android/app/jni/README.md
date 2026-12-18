# Vendored llama.cpp for Smart cleanup

This directory and the `dev/ffmpegkit/llama` package next to it are copied from
[llama-android](https://github.com/ffmpegkit-maintained/llama-android) v0.1.1 (MIT): its JNI bridge
(`llama_jni.cpp`), the CMake project that builds it, and the Kotlin wrapper that gives the app
`Llama.loadModel`, `Llama.complete` and `LlamaResult`.

The Kotlin and the bridge are unchanged, so `LocalSmartEngine` calls the same API it always did. What
changed is the llama.cpp underneath: the published AAR pins a July 2026 build, and that build refuses
Coot Scribe's GGUF —

```
llama_model_load: error loading model: missing tensor 'blk.0.ssm_beta.weight'
```

— because it wants a tensor the model does not have. The libraries in
`app/src/main/jniLibs/arm64-v8a` are therefore built from llama.cpp `000778bff`, which loads and runs
that model. ADR 0285 records why; `scripts/build-llama-android.sh` rebuilds them.

`CMakeLists.txt` differs from upstream in one way: llama.cpp is located by `-DLLAMA_DIR` rather than
a fixed `../../../../llama.cpp`, since the tree is cloned by the script instead of vendored here.
