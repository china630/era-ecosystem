# UAT — ERA Lab Connector 0.4.7

Manual checklist for the laboratory PC after the connector build **0.4.7** is installed. Capture one screenshot per row (az, and ru where the copy differs). Do not use production secrets in the screenshot filenames.

## Precondition

- Clinic server includes the 0.4.6 board plus this 0.4.7 board (`board.panelStatus`, `send-panels`).
- On an older server the board must show the banner «ERA serveri hələ panel göndərişi olan versiyaya yenilənməyib» and no «Gözləyir» badge. Screenshot that case too.
- 0.4.6 → 0.4.7 uses the same update key as 0.4.6. Confirm a test build 0.4.7.1 updates automatically. 0.4.4/0.4.5 still need a manual install.

## Checklist

| # | Check | Pass |
|---|---|---|
| 1 | Lövhə on a real patient shows the ordered panel titles (not one merged «Qan»). ECG and ultrasound are absent. | |
| 2 | A full panel is Hazır with received/expected from the server. Göndər sends that panel. | |
| 3 | Hamısını göndər lists Hazır then Qismən. Without the partial checkbox only Hazır is sent. | |
| 4 | Analytes that match no ordered lab panel sit under Sifarişsiz and cannot be sent. | |
| 5 | At 1440 and 1024 the patient list and the panel list scroll independently. The page itself does not scroll. Headers stay put. | |
| 6 | Proqram parametrləri keeps the same outer size across tabs. Shrinking the window does not dismiss it. Close only with ×, Ləğv et, Tamam, or Esc. | |
| 7 | Növbə and Port/dinləyici vəziyyəti follow the same close rule. | |
| 8 | Alətlər → Texnik rejimi opens a PIN dialog. A wrong PIN shows an error. A correct PIN enables Xam paketlər and Yenidən göndər. | |
| 9 | PIN change/remove is only under Proqram parametrləri → Təhlükəsizlik (Tamam / Tətbiq et). | |
| 10 | Uyğunsuz has the explanation line, one primary action per row, and no red «Sətri bağla» in the menu. No raw keys. | |
| 11 | Gələnlər rows are clickable. The drawer offers Düzəlt or Lövhə-də aç. Buffer rows are not labelled uyğunsuz. | |
| 12 | Növbə shows human reasons and the full word Təkrarla. Columns fit at 1024. | |
| 13 | Cihazlar column has no Naməlum cihaz when the listener name, LIS device, or vendor/model is known. Status bar is N/M of enabled listeners that are listening. | |
| 14 | Sidik microscopy shows values such as 3-5 /HPF. Yoxdur has no unit; g/s has a «görmə sahəsində» tooltip. | |

## What Dinləyicilər means

The Dinləyicilər tab and the Port/dinləyici vəziyyəti window show the **local** listener state on the laboratory PC: port, protocol, listening or off. Listener configuration is delivered by the ERA server and is only displayed and started here. Göndərmə rejimi is the server send policy and is read-only in that window.
