Real packets from the lab, 2026-12-02 (test runs, IDs 002683 / 002684).
Copy these *.bin files to:
  apps/era-lab-connector/internal/core/capture/testdata/lab-2026-12-02/

mindray_*  : stored payload WITHOUT MLLP wrapper (connector stripped SB/EB+CR before saving). To simulate the wire, wrap with framer.Wrap().
finecare_* : bare HL7 2.4, UTF-8, no MLLP.
mythic_*   : TRUNCATED at 1024 bytes by the old connector (no END_RESULT) -> use as "incomplete frame" tests.

cap_94719f59c5eb8056.bin  671  Mindray  PID-2 P-002684 (MSH-10=1)       md5 be338b03ee8dc45d2b99e931a0e1d0cf
cap_2257b9c0a9c17c5e.bin  558  Mindray  PID-2 p-002683 (MSH-10=2)       md5 9aa22c29c78885ccf0260d2a32818122
cap_4fa47ff6b98807d5.bin  489  Finecare no ID, OBR-3=6 (MSH-10=1033)    md5 b00e672732a8b37fb62e0fe6ed649dc6
cap_bdb759f81b304427.bin  489  Finecare byte-identical resend of above  md5 b00e672732a8b37fb62e0fe6ed649dc6
cap_d7193ccb5f8238fe.bin  423  Finecare OBR-3=002684 (MSH-10=1037)      md5 51e7c30ee6241c41227dcbe6c9c16ca3
cap_6aeeff61423af136.bin 1024  Mythic   SEQ 4, SID 002683 / PID P002683 md5 3f0adc8a5cb857e98b727bc0085b543a
cap_aa5369a53cf90668.bin 1024  Mythic   SEQ 5, SID 002684 / PID P002684 md5 5c25f3781ee74d458009ecea7f9c205a
