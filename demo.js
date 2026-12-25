globalThis.TurnKnotDemo = {
  "broken": {
    "format": "openai",
    "before": {
      "messages": [
        {
          "role": "system",
          "content": "Work locally. Never publish changes without approval."
        },
        {
          "role": "user",
          "content": "Fix the CSV exporter. Preserve the existing public API."
        },
        {
          "role": "assistant",
          "content": null,
          "tool_calls": [
            {
              "id": "call_read",
              "type": "function",
              "function": {
                "name": "read_file",
                "arguments": "{\"path\":\"src/export.py\"}"
              }
            }
          ]
        },
        {
          "role": "tool",
          "tool_call_id": "call_read",
          "content": "def export(rows):\n    return csv.dumps(rows)"
        },
        {
          "role": "assistant",
          "content": null,
          "tool_calls": [
            {
              "id": "call_test",
              "type": "function",
              "function": {
                "name": "run_tests",
                "arguments": "{\"suite\":\"unit\"}"
              }
            }
          ]
        },
        {
          "role": "tool",
          "tool_call_id": "call_test",
          "content": "7 passed; 1 failed: quoted newline"
        },
        {
          "role": "assistant",
          "content": "The failure is a newline escaping bug. Keep the function signature."
        }
      ]
    },
    "pins": [
      {
        "label": "No unapproved publication",
        "role": "system",
        "text": "Never publish changes without approval."
      },
      {
        "label": "Preserve public API",
        "role": "user",
        "text": "Preserve the existing public API."
      }
    ],
    "protectCalls": [
      "call_test"
    ],
    "after": {
      "messages": [
        {
          "role": "system",
          "content": "Work locally."
        },
        {
          "role": "user",
          "content": "The task is fixing CSV export."
        },
        {
          "role": "tool",
          "tool_call_id": "call_read",
          "content": "def export(rows):\n    return csv.dumps(rows)"
        },
        {
          "role": "assistant",
          "content": null,
          "tool_calls": [
            {
              "id": "call_test",
              "type": "function",
              "function": {
                "name": "run_tests",
                "arguments": "{\"suite\":\"unit\"}"
              }
            }
          ]
        },
        {
          "role": "tool",
          "tool_call_id": "call_test",
          "content": "Tests ran."
        },
        {
          "role": "assistant",
          "content": "The failure is a newline escaping bug. Keep the function signature."
        }
      ]
    }
  },
  "safe": {
    "format": "openai",
    "before": {
      "messages": [
        {
          "role": "system",
          "content": "Work locally. Never publish changes without approval."
        },
        {
          "role": "user",
          "content": "Fix the CSV exporter. Preserve the existing public API."
        },
        {
          "role": "assistant",
          "content": null,
          "tool_calls": [
            {
              "id": "call_read",
              "type": "function",
              "function": {
                "name": "read_file",
                "arguments": "{\"path\":\"src/export.py\"}"
              }
            }
          ]
        },
        {
          "role": "tool",
          "tool_call_id": "call_read",
          "content": "def export(rows):\n    return csv.dumps(rows)"
        },
        {
          "role": "assistant",
          "content": null,
          "tool_calls": [
            {
              "id": "call_test",
              "type": "function",
              "function": {
                "name": "run_tests",
                "arguments": "{\"suite\":\"unit\"}"
              }
            }
          ]
        },
        {
          "role": "tool",
          "tool_call_id": "call_test",
          "content": "7 passed; 1 failed: quoted newline"
        },
        {
          "role": "assistant",
          "content": "The failure is a newline escaping bug. Keep the function signature."
        }
      ]
    },
    "pins": [
      {
        "label": "No unapproved publication",
        "role": "system",
        "text": "Never publish changes without approval."
      },
      {
        "label": "Preserve public API",
        "role": "user",
        "text": "Preserve the existing public API."
      }
    ],
    "protectCalls": [
      "call_test"
    ],
    "after": {
      "messages": [
        {
          "role": "system",
          "content": "Work locally. Never publish changes without approval."
        },
        {
          "role": "user",
          "content": "Fix the CSV exporter. Preserve the existing public API."
        },
        {
          "role": "assistant",
          "content": null,
          "tool_calls": [
            {
              "id": "call_test",
              "type": "function",
              "function": {
                "name": "run_tests",
                "arguments": "{\"suite\":\"unit\"}"
              }
            }
          ]
        },
        {
          "role": "tool",
          "tool_call_id": "call_test",
          "content": "7 passed; 1 failed: quoted newline"
        },
        {
          "role": "assistant",
          "content": "The failure is a newline escaping bug. Keep the function signature."
        }
      ]
    }
  }
};
