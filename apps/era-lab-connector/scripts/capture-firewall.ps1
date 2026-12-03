# Prints (does NOT execute) netsh firewall rules for ERA Lab Connector P0 capture.
# Lab PC: 10.10.50.200  Mindray: 10.10.50.201  Finecare: 10.10.50.202  Mythic 18: 10.10.50.203
param(
  [string]$LabPC = "10.10.50.200",
  [string]$MindrayIP = "10.10.50.201",
  [string]$FinecareIP = "10.10.50.202",
  [string]$MythicIP = "10.10.50.203"
)

Write-Host @"
# Review then run elevated PowerShell on the lab PC ($LabPC):

netsh advfirewall firewall add rule name="ERA Lab Mindray HL7 TCP 7118" dir=in action=allow protocol=TCP localport=7118 remoteip=$MindrayIP
netsh advfirewall firewall add rule name="ERA Lab Finecare TCP 8001" dir=in action=allow protocol=TCP localport=8001 remoteip=$FinecareIP
netsh advfirewall firewall add rule name="ERA Lab Finecare UDP 8001" dir=in action=allow protocol=UDP localport=8001 remoteip=$FinecareIP
netsh advfirewall firewall add rule name="ERA Lab Finecare UDP 20035" dir=in action=allow protocol=UDP localport=20035 remoteip=$FinecareIP
netsh advfirewall firewall add rule name="ERA Lab Mythic18 TCP 8002" dir=in action=allow protocol=TCP localport=8002 remoteip=$MythicIP

# Optional loopback for sims on the same PC:
netsh advfirewall firewall add rule name="ERA Lab Sims TCP 7118 localhost" dir=in action=allow protocol=TCP localport=7118 remoteip=127.0.0.1
netsh advfirewall firewall add rule name="ERA Lab Sims TCP 8001 localhost" dir=in action=allow protocol=TCP localport=8001 remoteip=127.0.0.1
netsh advfirewall firewall add rule name="ERA Lab Sims UDP 8001 localhost" dir=in action=allow protocol=UDP localport=8001 remoteip=127.0.0.1
netsh advfirewall firewall add rule name="ERA Lab Sims UDP 20035 localhost" dir=in action=allow protocol=UDP localport=20035 remoteip=127.0.0.1
netsh advfirewall firewall add rule name="ERA Lab Sims TCP 8002 localhost" dir=in action=allow protocol=TCP localport=8002 remoteip=127.0.0.1
"@
