Real packets from the lab, 2026-12-03 (Mythic 18 firmware frames, test IDs). Times in meta are UTC; lab local time is Asia/Baku (+04).
Copy to: apps/era-lab-connector/internal/core/capture/testdata/lab-2026-12-03/

Mythic 18 (device 10.10.50.203 -> :8002):
- cap_ef892a72f7211dff.bin  CONNECT frame  `MYTHIC 1;;CONNECT;100118-010223;9\r`  (control frame, no patient)
- cap_120e33d51a832406.bin / cap_05ac7001803cb567.bin  STARTUP frames (control frames, no patient)
- cap_69c9ae4f10577552 (SEQ 3, PID 002678, SID 00001), cap_130f47c060f2a50a (SEQ 4, PID 002678, SID 00002),
  cap_0c7d16e11b11b6f1 (SEQ 5, PID 002676, SID 00003), cap_ae7ae07822731083 (SEQ 6, PID 002656, SID 00004, ALARMS R1),
  cap_96026d110158fbe8 (SEQ 7, PID 002686, SID 00005): full RESULT frames, CRC-16/MODBUS decimal after END_RESULT verified 5/5.
  *.ack.bin = ACK_RESULT;OK;\r that the connector sent.
Mindray: cap_c259642b2dc09083.bin  ORU^R01, PID-2 empty (no ID), OBR-2 label sanitized (original contained a person-like word,
  replaced by TESTLABEL, same length). Creatinine only, µ is byte 0xB5 (Latin-1).
No patient names are present in these packets (Mythic frames carry only numeric IDs).
