What turns speech into words on the phone itself (Ask DrillRig, the microphone). Nothing that is said leaves the phone.

ear-*.wasm      tinyasr, https://github.com/dkaraush/tinyasr (commit caecfc0), Apache License 2.0: LICENSE.txt. Not changed.
pause-*.bin     Silero VAD, https://github.com/snakers4/silero-vad, MIT License (gzip).
ta-te-kn-ml-*.bin, en-ru-uk-*.bin, hi-mr-ur-*.bin   the tinyasr models for these languages (gzip), Apache License 2.0. They were trained
                mostly on YODAS v3 (ESPnet, CC BY 3.0, https://huggingface.co/datasets/espnet/yodas3). They are not in the code: each
                build fetches them and checks them (scripts/voiceFiles.mjs).
