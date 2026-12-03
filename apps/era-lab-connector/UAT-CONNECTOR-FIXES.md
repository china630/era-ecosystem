# UAT — ERA Lab Connector fixes (0.1.1-p0-capture)

Lab PC `10.10.50.200`. Capture-only; no ERA sync.

## Prep

1. Sync PC clock with phone/internet; note offset.
2. Photo time screens on Mindray, Finecare, Mythic.
3. Copy new `era-lab-connector.exe` (UI shows `0.1.1-p0-capture`) + `portable.flag`. Keep existing `capture.yaml` (new defaults apply for empty `ack`).
4. Rename old `data` folder so this run is clean.
5. Print firewall cmds: `powershell -File .\scripts\capture-firewall.ps1` (admin applies). Ports 7118 / 8001 / 8002.
6. Paper log: exact wall-clock time per run.

## Scenarios

| # | Device | Action | Expect |
|---|--------|--------|--------|
| M1 | Mythic | ID `002683` | ~2.2–2.5 KB, `complete`, `frameEnd=end_result`, ACK `ACK_RESULT;OK;`, `.ack.bin`, `crc_ok` or `crc_unverified`, ID `002683 ok` |
| M2 | Mythic | `002684` | same; no retries within 20 min |
| M3 | Mythic | empty Patient ID | `idStatus=absent` → Uyğunsuz; packet saved + ACK if complete |
| M4 | Mythic | ID `6` | `invalid/bad_format` → Uyğunsuz |
| F1 | Finecare | ID `002683` and `002684` | OBR-3 ok; bare ACK in `.ack.bin` (no `0x0B`) |
| F2 | Finecare | no ID | OBR-3 sequence → invalid → Uyğunsuz |
| F3 | Finecare | resend same history; wait 40 min | no ~16 min retry; if retry → set `ackFraming: mllp` on finecare-tcp, restart, retest |
| D1 | Mindray | `p-002683` and `002684` | `.bin` starts `0B` ends `1C 0D`; wrapped ACK; `µ` readable; canon IDs |
| D2 | Mindray | empty Patient ID | absent → Uyğunsuz; OBR-3 sample ref |
| D3 | Mindray | two samples | two packets, different MSH-10 |
| T1 | All | compare `receivedAt` local vs paper | ≤5 s; deviceTime/clockOffset filled; Mythic often `clockSuspect` |
| E1 | — | Export + return folder + `logs` + photos of link settings | each packet: `.bin` `.txt` `.meta.json` `.ack.bin` |

## Pass criteria

Mythic frames complete with `END_RESULT` + ACK, no repeats. Finecare: no 16‑min retry after ACK (or document mllp flip). Mindray: MLLP wire + wrapped ACK. IDs `002683`/`002684` ok on all three; empty/`6` → Uyğunsuz. Failures: record exe version, time, `connId` from log.
