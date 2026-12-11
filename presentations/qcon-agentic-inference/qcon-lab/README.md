# QCon Agentic inference lab

## Live checkout lab

The browser runs two real Responses requests through a local Agentic API 0.11.0 gateway. It uses one fixed synthetic checkout and runs `lookup_checkout` locally in Python. The fixture returns 12550 cents for the standard checkout and 75 cents for the small checkout. Stored mode sends the saved response ID and tool result on request 2. Replay mode sends the original user input, prior output items, and matching tool result with `store:false`.

## Recorded browser exercise

Open `qcon-lab/#recorded` to predict the next request in the Money Bug trace. The browser checks the answer without a model, gateway, or code installation. The revealed excerpt shows the final two of 22 captured input items and their matching `call_id`. The evidence link covers the selected records and any separate probes.

## Run it locally

Download the lab ZIP from the lab page and unpack it. The ZIP includes the bridge, slides, and both videos.

Use Python 3.9 or newer for the bridge. Start with a locally reachable tool-capable vLLM server whose `/v1/responses` supports named tool selection. Use the model's documented tool-call parser. Have its exact served ID from `/v1/models` ready.

On Linux x86-64 or macOS, install the pinned Agentic API gateway in a Python 3.10 or newer virtual environment. This base package connects to an already-running vLLM and does not install a GPU runtime:

```sh
python -m pip install agentic-api==0.11.0
python -m agentic_api --version
python -m agentic_api serve --vllm-base-url http://127.0.0.1:8000 --host 127.0.0.1 --port 9000
```

For Linux ARM64, use a native `agentic-server` binary built from Agentic API v0.11.0. Confirm `agentic-server --version` says `0.11.0`, then use `agentic-server --llm-api-base http://127.0.0.1:8000 --gateway-host 127.0.0.1 --gateway-port 9000`. The gateway upstream argument is an origin without `/v1`. The bridge's gateway argument includes `/v1`.

In a second terminal, from the unpacked directory containing `index.html` and `qcon-lab/`:

```sh
curl --fail-with-body http://127.0.0.1:9000/ready
curl --fail-with-body http://127.0.0.1:9000/v1/models
python3 qcon-lab/bridge.py --root . --port 8765 --gateway http://127.0.0.1:9000/v1 --model Qwen/Qwen3.5-4B --qwen-no-thinking
```

Open `http://127.0.0.1:8765/qcon-lab/#live` for the live lab or `http://127.0.0.1:8765/` for the deck. The root route uses `qcon-agentic-inference.html` when `index.html` is absent. The bridge serves those deck entrypoints and files under `qcon-lab/` and `qcon-demos/`. Substitute the exact served model ID for `--model`. Omit `--qwen-no-thinking` for other model families. For an already running v0.11.0 gateway on another local port, pass its loopback `/v1` address. A trusted private port forward may make a gateway reachable on loopback. The bridge sends no credentials and accepts only `http://127.0.0.1:PORT/v1` destinations.

For each checkout and mode, select **Ask model for lookup**, then **Send tool result**. Look for a matching `call_id` and the expected cents. The client and gateway display selected request and response fields. The engine panel requires `--engine-log` pointing to a local upstream tap that observed the matching call ID in a real request or response. Health status checks that the gateway lists the model. It does not discover the gateway version, so confirm the installed version before startup.

If the bridge reports that the gateway is unreachable, check the port and confirm `/v1/models` directly. If the model does not return the requested tool call or expected integer, select **Ask model for lookup** again and check model and tool-parser compatibility. If a run has already submitted its tool output, start a new run. Use the two recorded demos in the deck when live inference is unavailable.

## Verify the bridge logic

```sh
python3 -m unittest discover -s qcon-lab -p 'test_bridge.py' -v
```

The tests use synthetic gateway responses to verify request shape, matching tool IDs, one-time continuation, and engine observation filtering. The browser exercise against a running gateway verifies real inference.
