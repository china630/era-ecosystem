# ERA LIS — глоссарий аналитов и маппинг приборов → каталог ERA

Дата сборки: 2026-12-03 (Asia/Baku). Статус: seed-кандидат для `LisCodeMap`; ничего в ERA/коннекторе не изменено.
Сопутствующий файл: `docs\era-lis-analyte-map.csv` (те же строки, машинно-читаемо).

## 0. Как читать (честные метки источника)

| Метка | Значение |
|---|---|
| **capture** | код/название реально пришли от прибора в наших захватах 2–3 дек 2026 (Mythic 18 — 7 кадров RESULT; Mindray — HL7 OBX; Finecare — HL7 OBX). |
| **assumed** | типовое имя теста для этой линейки приборов, **в наших захватах НЕ встречалось**; нужно подтвердить экспортом списка тестов прибора/ручным тестом. |
| **manual** | у ERA-аналита нет источника-прибора в нашей лаборатории — вводится вручную (моча, серология, кал, цитология и т. д.). |
| unit «inferred» | единицы в кадре Mythic C2 **не передаются**; единица выведена из референсных пределов, которые прибор присылает в кадре (4 значения на параметр: нижняя тревога, норма-мин, норма-макс, верхняя тревога + флаг `l`/`h`), и из стандарта гематологии. |
| LOINC | подсказки по памяти, **не сверены** с loinc.org — только как гипотеза для поля `loincCode`; перед использованием сверить. |

Источники ERA: `era-clinic/prisma/seed-data/diagnostic-lab-catalog.json` (v1.2.0, 51 панель) и `analyte-dictionary.json` (333 аналита, глобальная таблица `AnalyteDictionary`). LOINC в репозитории ERA отсутствует (поиск по seed-данным — 0 вхождений).

## 1. Итоговые числа

| Показатель | Значение |
|---|---|
| Кодов/тестов реально пришло от приборов (capture) | 25 |
| — Orphée Mythic 18 (гематология) | 18 |
| — Mindray (биохимия, BS-серия, модель по профилю) | 5 |
| — Wondfo Finecare FS-114 (иммунохимия) | 2 |
| Из них есть пара в каталоге ERA (mapped) | 24 |
| Из них без пары (AST/ALT — расчётное соотношение) | 1 |
| Из mapped нужна конвертация единиц | 2 |
| Предполагаемых имён (assumed, не наблюдались): Mindray / Finecare | 45 / 28 |
| — из них с парой в ERA / без пары | 71 / 2 (Fructosamine, Prealbumin) |
| ERA-аналитов всего (AnalyteDictionary) | 333 |
| ERA-аналитов с прибором-источником (capture) | 24 |
| ERA-аналитов с прибором-источником (capture + assumed) | 91 |
| ERA-аналитов без прибора-источника (ручной ввод / нет прибора) | 242 |

Вывод: по **наблюдённым** данным 24 из 25 кодов уже имеют пару в каталоге ERA; единственный «без пары» — расчётный AST/ALT. Реальные риски не в отсутствии пар, а в **неоднозначной семантике**: см. §5.

Сверка с кодом коннектора: таблица Mythic в §2 совпадает с `mythicDirect` в `internal/core/labmap/map.go` (там дополнительно алиас `THT`→`PLT-PCT`, в захватах не встречался). Конверсия ×10 для HGB/MCHC в этой таблице не хранится — нужен слой единиц.

## 2. Orphée Mythic 18 — 18 параметров (capture)

Протокол: Orphée «C2» text over TCP :8002, CRC-16/MODBUS (десятичный). Имена приходят короткими кодами в поле `CODE;value;…`. Единицы в кадре отсутствуют.

| Код прибора | Название | Ед. прибора (inferred) | ERA analyteCode | Ед. ERA | Коэф. (×) | Панели ERA | LOINC (гипотеза) | Источник | Примечание |
|---|---|---|---|---|---|---|---|---|---|
| WBC | White blood cells | 10^9/L | WBC | 10^9/L | 1 | LAB-CBC | 6690-2 | capture | frame limits 4.0-12.0 (alarm 2.0/15.0) |
| RBC | Red blood cells | 10^12/L | RBC | 10^12/L | 1 | LAB-CBC | 789-8 | capture | frame limits 4.00-6.20 |
| HGB | Hemoglobin | g/dL | HGB | g/L | 10 | LAB-CBC | 718-7 | capture | frame limits 11.0-17.0 (alarm 8.5/19.0) => g/dL; ERA catalog g/L (x10) |
| HCT | Hematocrit | % | HCT | % | 1 | LAB-CBC | 4544-3 | capture |  |
| PLT | Platelets | 10^9/L | PLT | 10^9/L | 1 | LAB-CBC | 777-3 | capture |  |
| LYM | Lymphocytes abs (3-part diff) | 10^9/L | LYMPH# | 10^9/L | 1 | LAB-CBC | 731-0 | capture |  |
| MON | Monocytes/mid abs (3-part diff) | 10^9/L | MXD# | 10^9/L | 1 | LAB-CBC | — | capture | 3-part diff MON = mid-cells; ERA has both MXD# and MONO#. TODO(verify) with lab head |
| GRA | Granulocytes abs (3-part diff) | 10^9/L | NEUT# | 10^9/L | 1 | LAB-CBC | 751-8 | capture | GRA includes neutrophils+eos+baso; ERA has no GRA#. Candidate to add GRA#. TODO(verify) |
| LYM% | Lymphocytes % | % | LYMPH% | % | 1 | LAB-CBC | 736-9 | capture |  |
| MON% | Monocytes/mid % | % | MXD% | % | 1 | LAB-CBC | — | capture | see MON |
| GRA% | Granulocytes % | % | NEUT% | % | 1 | LAB-CBC | 770-8 | capture | see GRA |
| MCV | Mean corpuscular volume | fL | MCV | fL | 1 | LAB-CBC | 787-2 | capture |  |
| MCH | Mean corpuscular Hb | pg | MCH | pg | 1 | LAB-CBC | 785-6 | capture |  |
| MCHC | MCH concentration | g/dL | MCHC | g/L | 10 | LAB-CBC | 786-4 | capture | frame limits 31.0-35.5 => g/dL; ERA g/L (x10) |
| RDW | Red cell distribution width | % | RDW-CV | % | 1 | LAB-CBC | 788-0 | capture | unit not in frame; limits 10-16 => % (CV); RDW-CV vs RDW-SD TODO(verify) |
| MPV | Mean platelet volume | fL | MPV | fL | 1 | LAB-CBC | 32623-1 | capture |  |
| PCT | Plateletcrit | % | PLT-PCT | % | 1 | LAB-CBC | — | capture | COLLISION: ERA code PCT = Procalcitonin (ng/mL). Must map via vendor/model alias, never identity |
| PDW | Platelet distribution width | fL | PDW | fL | 1 | LAB-CBC | — | capture | unit not in frame; limits 10-18; fL vs % TODO(verify) |

## 3. Mindray (HL7 2.3.1 / MLLP) — capture

OBX-3 пустой, ключ — OBX-4 (имя теста). В имени бывает суффикс метода в скобках (`Glucose (GOD-POD Method)`) — нормализуется. Единицы приходят в OBX-6. Модель «BS-240Pro» — допущение профиля коннектора: в MSH-3/4 пусто, **модель по захвату не подтверждена**.

| Имя из OBX-4 | Ед. прибора | ERA analyteCode | Ед. ERA | Коэф. | Панели ERA | LOINC (гипотеза) | Источник | Примечание |
|---|---|---|---|---|---|---|---|---|
| Glucose (GOD-POD Method) | mmol/L | GLU | mmol/L | 1 | LAB-BIOCHEM-DERMA;LAB-BIOCHEM-DETOKS;LAB-BIOCHEM-PREMIUM;LAB-BIOCHEM-STANDART;LAB-GLUCOSE;LAB-RENAL | 2345-7 | capture | strip "(… Method)" suffix; units from OBX-6 |
| Alanine Aminotransferase | U/L | ALT | U/L | 1 | LAB-BIOCHEM-DERMA;LAB-BIOCHEM-DETOKS;LAB-BIOCHEM-PREMIUM;LAB-BIOCHEM-STANDART;LAB-LIVER | 1742-6 | capture |  |
| Aspartate Aminotransferase | U/L | AST | U/L | 1 | LAB-BIOCHEM-DERMA;LAB-BIOCHEM-DETOKS;LAB-BIOCHEM-PREMIUM;LAB-BIOCHEM-STANDART;LAB-CARDIAC;LAB-LIVER | 1920-8 | capture |  |
| Creatinine (Sarcosine Oxidase Method) | µmol/L | CREA | µmol/L | 1 | LAB-BIOCHEM-DERMA;LAB-BIOCHEM-DETOKS;LAB-BIOCHEM-PREMIUM;LAB-BIOCHEM-STANDART;LAB-RENAL | 2160-0 | capture | µ is 0xB5 (Latin-1) in OBX-6 |
| AST/ALT | — | — нет пары — | — | — | — | — | capture | calculated ratio; connector ignores. No ERA analyte (candidate: DE-RITIS) |

## 4. Wondfo Finecare FS-114 (HL7 2.4 bare TCP) — capture

Ключ — числовой тест-код в OBX-3 + название в OBX-4. Наблюдались только два теста.

| OBX-3 код | OBX-4 имя | Ед. прибора | ERA analyteCode | Ед. ERA | Коэф. | Панели ERA | LOINC (гипотеза) | Источник | Примечание |
|---|---|---|---|---|---|---|---|---|---|
| 30 | Vitamin D | ng/mL | VITD | ng/mL | 1 | LAB-VITAMIN | 1989-3 | capture | OBX-7 holds reference text with zones; mojibake in raw (UTF-8 read as Latin-1) |
| 27 | T3 | nmol/L | TT3 | nmol/L | 1 | LAB-THYROID | 3053-6 | capture | total T3 |

## 5. Неоднозначности и коллизии (требуют решения)

1. **Коллизия `PCT`.** Mythic `PCT` = тромбокрит (→ `PLT-PCT`, %), а в ERA `PCT` = прокальцитонин (ng/mL). У Finecare тоже есть тест PCT (прокальцитонин). Значит identity-маппинг «код прибора = код ERA» **опасен**: маппинг обязан быть привязан к (производитель, модель).
2. **Mythic 3-part diff**: `MON` и `GRA` — не то же, что `MONO`/`NEUT`. Сейчас: MON→`MXD`, GRA→`NEUT`. В ERA нет `GRA#/GRA%` — кандидаты на добавление (чтобы не подменять семантику).
3. **Единицы**: `HGB` и `MCHC` прибор выдаёт в g/dL, каталог ERA — g/L (×10). `PDW`: fL или % — неизвестно (в кадре единицы нет). `RDW`: CV или SD — неизвестно.
4. **AST/ALT** (расчётное соотношение Mindray) — пары нет; кандидат `DE-RITIS` или игнор (сейчас игнор в коннекторе).
5. **Mindray единицы** для assumed-тестов зависят от настройки конкретной лаборатории (mmol/L vs mg/dL, CRP mg/L vs mg/dL); по captured Glucose/Creatinine видно SI — для остальных это допущение.
6. **Finecare** — тест-коды OBX-3 известны только для 27 (T3) и 30 (Vitamin D); остальное нужно собрать снимком реального списка/тестовыми прогонами.

## 6. Предполагаемые имена (assumed — НЕ наблюдались)

Это заготовка для ускорения настройки; каждая строка требует подтверждения (ввести тест в приборе или выгрузить его список тестов). Единицы прибора неизвестны; конвертация не заполнена.

### 6.1 Mindray (типовая биохимия BS-серии)

| Предполагаемое имя OBX-4 | → ERA | Ед. ERA | Панели ERA (кол-во) | Статус |
|---|---|---|---|---|
| Urea | UREA | mmol/L | 5 | mapped_assumed |
| Blood Urea Nitrogen | BUN | mmol/L | 4 | mapped_assumed |
| Uric Acid | UA | µmol/L | 5 | mapped_assumed |
| Total Bilirubin | TBIL | µmol/L | 5 | mapped_assumed |
| Direct Bilirubin | DBIL | µmol/L | 5 | mapped_assumed |
| Indirect Bilirubin | IBIL | µmol/L | 5 | mapped_assumed |
| Total Protein | TP | g/L | 5 | mapped_assumed |
| Albumin | ALB | g/L | 5 | mapped_assumed |
| Globulin | GLOB | g/L | 5 | mapped_assumed |
| Albumin/Globulin | AG | — | 5 | mapped_assumed |
| Gamma-Glutamyl Transferase | GGT | U/L | 5 | mapped_assumed |
| Alkaline Phosphatase | ALP | U/L | 5 | mapped_assumed |
| Cholesterol | CHOL | mmol/L | 5 | mapped_assumed |
| HDL-Cholesterol | HDL | mmol/L | 5 | mapped_assumed |
| LDL-Cholesterol | LDL | mmol/L | 5 | mapped_assumed |
| Triglyceride | TRIG | mmol/L | 5 | mapped_assumed |
| C-Reactive Protein | CRP | mg/L | 6 | mapped_assumed |
| Amylase | AMY | U/L | 4 | mapped_assumed |
| Lipase | LIPASE | U/L | 4 | mapped_assumed |
| Lactate Dehydrogenase | LDH | U/L | 6 | mapped_assumed |
| Creatine Kinase | CK | U/L | 5 | mapped_assumed |
| CK-MB | CKMB | ng/mL | 1 | mapped_assumed |
| Hydroxybutyrate Dehydrogenase | HBDH | U/L | 5 | mapped_assumed |
| Cholinesterase | CHE | U/L | 5 | mapped_assumed |
| Lactate | LAC | mmol/L | 4 | mapped_assumed |
| Ammonia | NH3 | µmol/L | 4 | mapped_assumed |
| Calcium | CA | mmol/L | 2 | mapped_assumed |
| Phosphorus | P | mmol/L | 2 | mapped_assumed |
| Magnesium | MG | mmol/L | 2 | mapped_assumed |
| Iron | FE | µmol/L | 5 | mapped_assumed |
| UIBC | UIBC | µmol/L | 4 | mapped_assumed |
| Total Iron Binding Capacity | TIBC | µmol/L | 5 | mapped_assumed |
| Sodium | NA | mmol/L | 1 | mapped_assumed |
| Potassium | K | mmol/L | 1 | mapped_assumed |
| Chloride | CL | mmol/L | 1 | mapped_assumed |
| Total Carbon Dioxide | TCO2 | mmol/L | 2 | mapped_assumed |
| Ferritin | FERR | ng/mL | 6 | mapped_assumed |
| Transferrin | TRF | g/L | 4 | mapped_assumed |
| Hemoglobin A1c | HBA1C | % | 1 | mapped_assumed |
| Cystatin C | CYSC | mg/L | 1 | mapped_assumed |
| Apolipoprotein A1 | APOA1 | g/L | 1 | mapped_assumed |
| Apolipoprotein B | APOB | g/L | 1 | mapped_assumed |
| Fructosamine | — нет — | — | 0 | no_era_pair |
| Prealbumin | — нет — | — | 0 | no_era_pair |
| Homocysteine | HCY | µmol/L | 1 | mapped_assumed |

### 6.2 Finecare FS-114 (типовое FIA-меню)

| Предполагаемое имя OBX-4 | → ERA | Ед. ERA | Панели ERA (кол-во) | Статус |
|---|---|---|---|---|
| TSH | TSH | mIU/L | 1 | mapped_assumed |
| T4 | TT4 | nmol/L | 1 | mapped_assumed |
| FT3 | FT3 | pmol/L | 1 | mapped_assumed |
| FT4 | FT4 | pmol/L | 1 | mapped_assumed |
| hCG | BHCG | mIU/mL | 1 | mapped_assumed |
| CRP | CRP | mg/L | 6 | mapped_assumed |
| hs-CRP | HSCRP | mg/L | 1 | mapped_assumed |
| PCT | PCT | ng/mL | 1 | mapped_assumed |
| Ferritin | FERR | ng/mL | 6 | mapped_assumed |
| HbA1c | HBA1C | % | 1 | mapped_assumed |
| PSA | PSA | ng/mL | 2 | mapped_assumed |
| f-PSA | FPSA | ng/mL | 1 | mapped_assumed |
| CEA | CEA | ng/mL | 1 | mapped_assumed |
| AFP | AFP | ng/mL | 1 | mapped_assumed |
| CA125 | CA125 | U/mL | 1 | mapped_assumed |
| CK-MB | CKMB | ng/mL | 1 | mapped_assumed |
| cTnI | TNI | ng/mL | 1 | mapped_assumed |
| NT-proBNP | NTPROBNP | pg/mL | 1 | mapped_assumed |
| D-Dimer | DDIMER | ng/mL | 1 | mapped_assumed |
| Cortisol | CORT | nmol/L | 1 | mapped_assumed |
| Insulin | INS | µU/mL | 1 | mapped_assumed |
| LH | LH | mIU/mL | 1 | mapped_assumed |
| FSH | FSH | mIU/mL | 1 | mapped_assumed |
| Prolactin | PRL | ng/mL | 1 | mapped_assumed |
| Progesterone | P4 | ng/mL | 1 | mapped_assumed |
| Estradiol | E2 | pg/mL | 1 | mapped_assumed |
| Testosterone | TESTO | ng/dL | 1 | mapped_assumed |
| Myoglobin | MYO | ng/mL | 1 | mapped_assumed |

## 7. Коды прибора без пары в ERA (кандидаты в каталог)

| Прибор | Код / имя | Что делать |
|---|---|---|
| Orphée Mythic 18 | GRA (abs) / GRA%  | Добавить аналиты `GRA#`, `GRA%` в AnalyteDictionary (3-part diff), вместо подмены NEUT |
| Orphée Mythic 18 | MON / MON% | Решить: `MXD#/%` (текущее) или отдельный `MON#/%` для 3-part; зафиксировать в алиасе модели |
| Mindray | AST/ALT | Либо аналит `DE-RITIS` (расчётный, без ед.), либо ignore в алиасах платформы |
| Mindray (assumed) | Fructosamine | Нет в ERA — кандидат |
| Mindray (assumed) | Prealbumin | Нет в ERA — кандидат |

## 8. ERA-аналиты без прибора-источника в нашей лаборатории

Ввод вручную (либо появится другой прибор). Для каждой категории — коды ERA (кол-во). Это включает всю мочу и инфекции.

- **serology** (38): `Anti-CMV-IgG`, `Anti-CMV-IgM`, `Anti-HBc`, `Anti-HBe`, `Anti-HBs`, `Anti-HCV`, `Anti-HIV`, `BRUCELLA`, `CMV-IgG`, `CMV-IgM`, `CP-IgM`, `EBV-VCA-IgG`, `EBV-VCA-IgM`, `HAV-IgG`, `HAV-IgM`, `HBeAg`, `HBsAg`, `HBV-DNA`, `HCV-RNA`, `HP-IgG`, `HSV1-IgG`, `HSV1-IgM`, `HSV2-IgG`, `HSV2-IgM`, `IGRA-MITOGEN`, `IGRA-NIL`, `IGRA-RESULT`, `IGRA-TB`, `MP-IgM`, `PARVO-IgG`, `PARVO-IgM`, `RPR`, `RUB-IgG`, `RUB-IgM`, `RUBELLA-IgG`, `TOXO-IgG`, `TOXO-IgM`, `WIDAL`
- **urine** (37): `U-BACT`, `U-BIL`, `U-BLD`, `U-CAST`, `U-CLARITY`, `U-COLOR`, `U-EPI`, `U-GLU`, `U-KET`, `U-LEU`, `U-MUCUS`, `U-NIT`, `U-PH`, `U-PRO`, `U-RBC`, `U-SALT`, `U-SG`, `U-URO`, `U-WBC`, `UC-GROWTH`, `UC-ORG`, `UC-SENS`, `U-VOL`, `U-YEAST`, `U-EPI-SQ`, `U-EPI-TRANS`, `U-EPI-RENAL`, `U-CAST-HYA`, `U-CAST-GRAN`, `U-CAST-WAX`, `U-CRY-CAOX`, `U-CRY-TPH`, `U-CRY-UA`, `U-CRY-AMOR`, `U-TRICH`, `U-RBC-FRESH`, `U-RBC-DYSM`
- **biochemistry** (23): `AA-PROF`, `AAT`, `ACE`, `ACP`, `ADA`, `BILE`, `CARN`, `CERU`, `EGFR`, `EPO`, `G6PD`, `HAPT`, `ICA`, `LPA`, `OSMO`, `OSTEO`, `PEP`, `SAA`, `UACR`, `UPRO-24`, `VLDL`, `ZON`, `BUN-CREA`
- **hematology** (20): `BASO#`, `BASO%`, `EOS#`, `EOS%`, `ESR`, `MONO#`, `MONO%`, `P-LCR`, `RDW-SD`, `RETIC`, `SMEAR-NOTE`, `SMEAR-PLT`, `SMEAR-RBC`, `SMEAR-WBC`, `RET#`, `IRF`, `NRBC#`, `NRBC%`, `IG#`, `IG%`
- **allergy** (16): `IGE-CAT`, `IGE-DOG`, `IGE-DUST`, `IGE-EGG`, `IGE-FISH`, `IGE-FOOD-NOTE`, `IGE-MILK`, `IGE-MOLD`, `IGE-PANEL`, `IGE-PEANUT`, `IGE-PED-NOTE`, `IGE-POLLEN-GRASS`, `IGE-POLLEN-TREE`, `IGE-SOY`, `IGE-TOT`, `IGE-WHEAT`
- **hormones** (14): `ACTH`, `AMH`, `ATG`, `ATPO`, `CALCIT`, `DHEAS`, `GH`, `IGF1`, `INHB`, `INHIBINB`, `OHP17`, `PTH`, `SHBG`, `TG`
- **molecular** (13): `CT`, `FLU-A`, `FLU-B`, `HPV-16`, `HPV-18`, `HPV-COMMENT`, `HPV-OTHER-HR`, `HSV12`, `NG`, `RSV`, `SARS-COV2`, `TV`, `UU`
- **stool** (11): `CP-COLOR`, `CP-CONS`, `CP-FAT`, `CP-MUSCLE`, `CP-STARCH`, `CP-WBC`, `S-CALPRO`, `S-ELAST`, `S-HELICO`, `S-OAP`, `S-OCCULT`
- **cytology** (9): `GS-CAND`, `GS-CLEAN`, `GS-EPI`, `GS-FLORA`, `GS-TRICH`, `GS-WBC`, `PAP-COMMENT`, `PAP-INFLAM`, `PAP-RESULT`
- **vitamins_iron** (8): `B1`, `B12`, `B6`, `CU`, `FOL`, `FOLATE`, `SE`, `ZN`
- **tumor_markers** (8): `CA153`, `CA199`, `CYFRA`, `HE4`, `NSE`, `PSARATIO`, `S100`, `SCC`
- **microbiology** (8): `MC-GROWTH`, `MC-ORG`, `MC-SENS`, `MC-SITE`, `SP-AFB`, `SP-APPEAR`, `SP-CULT`, `SP-WBC`
- **rheumatology** (7): `ACCP`, `ANA`, `ANCA`, `ASO`, `C3`, `C4`, `RF`
- **immunology** (7): `DGP-IGA`, `EMA-IGA`, `IGA`, `IGG`, `IGM`, `TTG-IGA`, `TTG-IGG`
- **coagulation** (6): `APTT`, `AT3`, `FIB`, `INR`, `PT`, `TT`
- **metabolic** (4): `CPEP`, `GLU-F`, `HOMA`, `MAU`
- **andrology** (4): `SEM-CONC`, `SEM-MORPH`, `SEM-MOT`, `SEM-VOL`
- **histology** (3): `HISTO-MACRO`, `HISTO-MICRO`, `HISTO-SITE`
- **immunohematology** (2): `ABO`, `RH`
- **toxicology** (2): `DS-COMMENT`, `DS-PANEL`
- **cardiac** (1): `BNP`
- **inflammation** (1): `IL6`

Примечания: `ESR`, `RETIC`, `RET#`, `NRBC`, `IG`, `RDW-SD`, `P-LCR` и др. в гематологии не приходят с Mythic 18 (3-part, 18 параметров) — ручной ввод или другой прибор. Часть «биохимии/гормонов» из этого списка может быть покрыта assumed-именами из §6 после подтверждения (см. таблицу §1).

## 9. Платформенный глоссарий (общий для всех клиник, не tenant)

### 9.1 Принцип

Названия аналитов у приборов отличаются по производителю, модели, прошивке и языку/настройкам лаборатории. Поэтому:

- **Канон (platform-level)** — один раз на платформу: `AnalyteDictionary` в ERA **уже глобальный** (нет `organizationId`, `code` уникален) — расширяем его, а не создаём второй справочник. Добавить: `loincCode` (только где уверены, иначе NULL), `ucumUnit`, `canonicalUnit`, `kind` (NUMERIC/QUALITATIVE/CALCULATED), `status` (ACTIVE/PROPOSED/DEPRECATED).
- **Алиасы приборов (platform-level)** — новая глобальная таблица `InstrumentAnalyteAlias`: (`vendor`, `model`, `firmwareFrom/To` nullable, `protocol`, `deviceCode`, `deviceName` нормализованное, `deviceUnit`, `analyteCode` → AnalyteDictionary, `unitFactor`, `unitOffset`, `evidence` = CAPTURE | MANUAL | ASSUMED | TENANT_PROMOTED, `confidence`, `verifiedAt`, `sourceRef` — на файл капчи/мануал). Уникальность: (vendor, model, protocol, normalized key, firmware range).
- **Tenant только подтверждает/переопределяет**: существующий `LisCodeMap` (deviceCode → analyteCode → serviceCode, unitFactor/unitOffset, orderable) становится слоем override. Состояния: `INHERITED` (подтверждено клиникой, взято из платформы), `OVERRIDDEN`, `REJECTED`, `PRIVATE`. Привязка к услугам/панелям (`serviceCode`, `orderable`) — всегда tenant, т.к. каталоги услуг у клиник разные (никакого хардкода клиник вроде Nafta).

### 9.2 Цепочка разрешения кода

1. `LisCodeMap` клиники/устройства (override) → 2. `InstrumentAnalyteAlias` по (vendor, model, protocol, key, firmware) → 3. нормализованное имя + синонимы канона (без identity-fallback для неоднозначных кодов вроде `PCT`) → 4. `unrecognized` (хранится как нераспознанный, виден в «Кодовая карта → Нераспознанные», предлагает «Назначить»).

### 9.3 Автосбор и пополнение

- Коннектор при каждом новом `deviceCode/name` отправляет «увиденный код» (vendor/model/firmware/код/имя/единица/пример значения) → платформа создаёт `PROPOSED` алиас (или счётчик наблюдений).
- При первом подтверждении клиникой (пара с аналитом) — алиас помечается `TENANT_PROMOTED`, видимый другим клиникам как *предложение*, но не как подтверждённый факт до ревью платформы (чтобы ошибка одной клиники не распространилась).
- Seed платформенных алиасов = `era-lis-analyte-map.csv` (только `evidence=capture` сразу ACTIVE; `assumed` — PROPOSED).
- Единицы: конверсия задаётся в алиасе (модельная особенность, например Mythic g/dL→g/L ×10), tenant может переопределить (настройка единиц в приборе).
- Версионирование: алиасы append-only (`supersededBy`), чтобы старые результаты оставались интерпретируемыми.

### 9.4 Что дальше (предложение, без реализации)

1. Миграция create-only: `AnalyteDictionary` +loincCode/ucumUnit/kind/status; новая `InstrumentAnalyteAlias`; `LisCodeMap` +`state`, +`aliasId`.
2. Загрузить seed из CSV (capture → ACTIVE).
3. UI «Лаборатория → Кодовая карта / Глоссарий»: подтвердить, переопределить, назначить для нераспознанных.
4. Сверить LOINC-подсказки из CSV с loinc.org перед заполнением `loincCode`.
5. Добавить GRA#/GRA%/DE-RITIS в канон после решения лаб-врача.

## 10. Открытые вопросы

- Подтвердить фактическую модель Mindray (MSH пуст) и версию прошивки; Mythic — модель/версия (C2).
- Выгрузить полный список тестов Mindray (OBX-4 имена) и Finecare (OBX-3 коды) — заменить assumed на capture.
- Уточнить единицы Mythic `PDW` и вариант `RDW` у лаб-врача/мануала.
- Решение по `MON`/`GRA` (3-part diff).
