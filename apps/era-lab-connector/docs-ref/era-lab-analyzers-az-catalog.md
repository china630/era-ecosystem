# Lab analyzers in Azerbaijan: catalog for ERA Lab Connector (v1.0)

> Собрано 01.12.2026 для ERA Lab Connector (см. `docs/era-lab-connector-spec.md`, §21). Только открытые источники: сайты дистрибьюторов в Баку, страницы оборудования лабораторий, госзакупки (через агрегаторы тендеров), технические мануалы.
>
> **Как читать.**
> - **Уверенность (присутствие в АЗ):**
>   - **В** — модель названа на сайте лаборатории в АЗ или в госзакупке АЗ;
>   - **С** — модель в каталоге или на сайте официального дистрибьютора в Баку (продаётся, но где стоит, не видели);
>   - **Н** — по АЗ подтверждения нет, модель взята по региону (СНГ, Турция) или из-за популярности бренда, пометка **[регион]**.
> - **Протокол и интерфейс:** из мануала производителя, если ссылка «мануал». Если только из сторонних гайдов интеграторов (Catenix, ailaboratorysystem, metrolabpro), стоит пометка **(вторичн.)** и нужна проверка по мануалу. Остальное — **уточнить**.
> - Модели, в которых мы **уверены** (уверенность «В»), поставлены первыми в каждой группе. Они же — первые кандидаты в профили (§21 ТЗ).

---

## 1. Кто что возит в Баку (официальные дистрибьюторы)

| Производитель | Дистрибьютор в АЗ | Что подтверждено | Уверенность | Источник |
|---|---|---|---|---|
| **Mindray** (IVD) | **Medsol MMC** — официальный дистрибьютор IVD (объявление 04.12.2025) | EU-5600 PRO в каталоге | В | [medsol.az/en/blog/31](https://medsol.az/en/blog/31), [EU-5600 PRO](https://medsol.az/en/products/laboratory-54/225) |
| Mindray (поставки в госсектор) | **Medaz MMC** (выигрывает тендеры на реагенты Mindray), **Medigroup** (продаёт BS-240) | CAL 6000, C3100, CL-1200i в тендере ATU; CL-1000i на сайте Medaz | В | [tenderimpulse 6760370](https://tenderimpulse.com/government-tenders/azerbaijan/purchase-of-hematological-coagulation-and-hormone-reagents-for-mindray-cal-6000-6760370), [medazmed.com CL-1000i](https://medazmed.com/product/32/cl-1000i-mindray), [medigroup.az BS-240](https://medigroup.az/en/mehsul/biokimyevi-analizator-mindray-bs-240/) |
| **Sysmex** | **Spektr Med MMC** — гематология, моча, проточная цитометрия, гемостаз | Ремонт XN-550 в НИИ лёгочных болезней (контракт 23.12.2024) | В | [sysmex-europe.com distributors](https://www.sysmex-europe.com/company/contacts/distributors/), [biddetail 22496663](https://www.biddetail.com/contract-awards/22496663$a7922fe9-8d6c-48ca-9ac4-7701ae269d87) |
| **Roche Diagnostics** | **Labservis LTD** (с 2004 г.; также Human, Bio-Rad D-10) | cobas c111, c501/6000, c702/8000, e411, e601, 5800; тендеры на реагенты cobas c501/e411, c311/e411 | В | [labservis.com/az/products](https://www.labservis.com/az/products), [labservis projects](https://www.labservis.com/en/projects), [tenderimpulse 6890007](https://tenderimpulse.com/government-tenders/azerbaijan/purchase-of-biochemical-reagents-for-cobas-c-501-analyzer-roche-cobas-e-411-anal-6890007), [azerbaijantenders c311/e411](https://www.azerbaijantenders.com/tender/purchase-immunoserological-and-biochemical-reagents-roche-cobas-c311-and-roche-cobas-e411-devices-me-7a9ac97.php) |
| **Abbott** | **Albatros Health Care** (с 2005 г.) | ARCHITECT (национальная программа ВИЧ 2011), Alinity ci/c (Республиканский педиатрический центр), трек Abbott в Liv Bona Dea, ARCHITECT в Euromed, Alinity в Referans | В | [albatros.az/projects](https://albatros.az/projects), [albatros.az/partners](https://albatros.az/partners) |
| **Siemens Healthineers** | **AMECO LLC** | Atellica Solution / Atellica CI (первый проект — НИИ лёгочных болезней); Immulite 2000 в тендере ATU | В | [ameco.az/atellica-portfolio](https://www.ameco.az/atellica-portfolio), [e-huquq.az](https://www.e-huquq.az/az/news/xeberler/99367.html) |
| **Beckman Coulter** | **Triolab** (филиал в Баку) | UniCel DxI 800 в Referans | В (DxI) | [beckman.com/contact-us/azerbaijan](https://www.beckman.com/contact-us/azerbaijan), [referans CoLab](https://referansclc.com/services/laborator-ya-xidm-tl-ri/laborator-avadanl-qlar/colab-b-l-m/) |
| **Snibe** (Maglumi, Biossays, Molecision) | **Imago Medical Systems** | Maglumi X8/X3/2000/800, Biossays C8/240 Plus/E6, Biolumi 8000, Molecision S6/MP | С | [imago.az/laboratoriya](https://www.imago.az/laboratoriya?lang=en) |
| **Human GmbH** | **Labservis LTD** (эксклюзив с 2000 г.) | HumaCount 30TS, HumaStar 100/200 | С | [labservis HumaCount 30TS](https://www.labservis.com/en/3_part_diff_system_humacount_30ts), [HumaStar 100](https://www.labservis.com/en/humastar_100_clinical_chemistry_analyzer) |
| **Bio-Rad** (D-10) | **Labservis LTD** | D-10 в каталоге; CFX96 поставлен в Минобороны | С | [labservis D-10](http://www.labservis.com/en/d_10_hemoglobin_testing_system), [labservis projects](https://www.labservis.com/en/projects) |
| **Dirui** | **ASMedical** | каталог Dirui (гематология, биохимия, коагулометрия, иммунология, моча) | С | [asmedical.az Dirui PDF](https://asmedical.az/wp-content/uploads/2025/06/1_Dirui.pdf) |
| **Erba** (Lachema / Mannheim) | **Ascent LLC** | официальный дистрибьютор | С | [ascent.az](https://ascent.az/) |
| **Radiometer** | **Besan MMC** | ABL90 FLEX | С | [radiometer.com Azerbaijan](https://www.radiometer.com/en/about-radiometer/world-contacts/azerbaijan), [besanmmc.com](https://www.besanmmc.com/en/mahsuller_hizmetler/analytical-devices/) |
| **Werfen / IL** | **Global Business Company** | GEM Premier (газы крови) | С | [werfen.com distribution network](https://www.werfen.com/en/our-distribution-network) |
| **Boditech** | **PremiumMed** | ichroma M2 / M3 | С | [premiummed.az](http://premiummed.az/products/product/43) |
| **Tosoh** | Medal.az (карточка товара) | HLC-723 GX | С | [medal.az](https://medal.az/products/item/5) |
| **DNA-Technology** (ПЦР) | **Nesil Group** | DTprime II | С | [nesilgroup.az DTprime II](https://nesilgroup.az/tr/dtprime-ii.html) |
| Stago | **не найден** (в списке Stago страны нет) | — | Н | [stago.com distributors](https://www.stago.com/worldwide/distributors/) |
| Sebia | **не найден** (ближайший офис — Дубай) | — | Н | [sebia.com worldwide](https://www.sebia.com/sebia/worldwide-presence/) |
| Wondfo, Getein, Urit, Rayto, Zybio, Dymind, Medica, Orphée | **не найдены** в открытых источниках. Wondfo Finecare и Orphée Mythic 18 стоят у нас в пилотной лаборатории | — | Н (кроме пилота) | — |

**Лаборатории и больницы, у которых оборудование видно публично:**
- **Referans** (около 50 филиалов): Abbott ARCHITECT c4000, i1000SR, Alinity; Beckman UniCel DxI 800; Mindray H-120; Mindray BC-6200; Sysmex CS-2500; Diesse Cube 30 Touch (СОЭ) ([CoLab](https://referansclc.com/services/laborator-ya-xidm-tl-ri/laborator-avadanl-qlar/colab-b-l-m/), [гематология](https://referans.io/services/laborator-ya-xidm-tl-ri/laborator-avadanl-qlar/hematologiya-b-l-m/)).
- **MediClub**: «Roche, Abbott, Hitachi, Sysmex, Phadia, ThermoFisher»; Phadia 200 ImmunoCAP. Модели, кроме Phadia, не названы ([mediclub.az](https://www.mediclub.az/az/laboratories)).
- **Liv Bona Dea**: трек Abbott ([albatros projects](https://albatros.az/projects)).
- **Euromed**: Abbott ARCHITECT. **Республиканский педиатрический центр**: Alinity ci + c. **Республиканский банк крови**: Alinity s (там же).
- **ATU, Учебно-хирургическая клиника** (тендеры): Mindray CAL 6000, C3100, CL-1200i; Roche cobas c501, e411; Siemens Immulite 2000.
- **Гостаможня** (тендер): Roche cobas c311, e411.
- **НИИ лёгочных болезней**: Sysmex XN-550; Siemens Atellica CI.
- **Medilab, Lancet**: оборудование публично не найдено. «Lanset» в Баку — клиника и диагностический центр, сети лабораторий Lancet в АЗ **не нашли**.

---

## 2. Каталог моделей

Колонки: **Напр.** — направление; **Дистр.** — дистрибьютор в АЗ; **Двунапр.** — двунаправленный обмен или запрос заданий с прибора (host query); **Ув.** — уверенность в присутствии в АЗ; **Пр.** — приоритет для коннектора (1 — первая волна).

### 2.1 Гематология
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Mindray | **BC-6200 / BC-6000** | Medsol | HL7 v2.3.1, MLLP | TCP; **анализатор — TCP-сервер** (держит одно соединение LIS) | Да: ORM^O01 / ORR^O02, LIS обязан ответить за 10 с | Номер в OBR; кодировка «UNICODE» в MSH-18 (UTF-8, **уточнить**); гистограммы и скатерграммы в **Base64**; синхронный ACK | [BC-6000 Comm Protocol V1.0](https://pdfcoffee.com/bc-6000-series-communication-protocol-v10-english-pdf-free.html) | В (Referans) | 1 | там же |
| 2 | Mindray | **CAL 6000** (линия на базе BC-6800Plus) | Medaz | HL7 (версия **уточнить**) | TCP, **уточнить** | **уточнить** | — | нет | В (тендер ATU) | 2 | [tenderimpulse 6760370](https://tenderimpulse.com/government-tenders/azerbaijan/purchase-of-hematological-coagulation-and-hormone-reagents-for-mindray-cal-6000-6760370) |
| 3 | Mindray | **BC-5000 / BC-5150 / BC-30s** | Medsol | HL7 | LAN | Да (брошюра BC-5000) | Детали — **уточнить** по протоколу BC-5000 | [брошюра BC-5000](https://www.mindray.com/content/dam/xpace/en_in/resources/brochures/bc-5000-product-brochure-en_in.pdf) | С | 1 | там же |
| 4 | Sysmex | **XN-550 / XN-350 (XN-L)** | Spektr Med | ASTM E1394-97; E1381-02 по RS-232; по TCP два режима: «E1381-95» (без ENQ/ACK/EOT) и «E1381-02» | RS-232 или TCP; **по TCP хост — сервер, прибор — клиент** | Да: запись `Q` (запрос заданий) | Номер в O-4 (`^^номер^B`); IP-сообщения (флаги); `----` = ошибка, `++++` = вне диапазона; TCP-кадр до 63 993 символов | [XN-L ASTM Host Interface Rev6](https://pdfcoffee.com/xn-550-series-astm-host-interface-specifications-en-rev6-r315005-pdf-free.html) | В (тендер) | 1 | там же |
| 5 | Sysmex | **XN-1000 / XN-series** | Spektr Med | ASTM E1394 / E1381 | RS-232 или TCP | Да (`Q`) | Как у XN-L | [XN ASTM Host Interface v10](https://pdfcoffee.com/xn-series-astm-host-interface-specificationsenver100-r311016-pdf-free.html) | С | 1 | там же |
| 6 | Sysmex | **XP-300 / XS-800i** | Spektr Med; XS-800 у SEBA Koreya Med | ASTM E1394-97 / E1381-02 (XP) | RS-232 (9600 8N1) или LAN | **уточнить** | XS — **уточнить** | [XP ASTM spec (scribd)](https://www.scribd.com/document/412871760/XP-Series-ASTM-Communication-Specifications-en-Ver-1-0-R312006) (вторичн.) | С | 2 | [metrolabpro XP](https://www.metrolabpro.com/analyzers/sysmex-xp-series), [sebakoreyamed.az](https://sebakoreyamed.az/en/pages/98/100/devices/50) |
| 7 | Human | **HumaCount 5D** | Labservis | HL7 v2.3.1, MLLP, UTF-8 | TCP, постоянное соединение | Да: ORM^O01 / ORR^O02 | — | [HumaCount 5D LIS manual (scribd)](https://www.scribd.com/document/940588006/HumaCount5D-LISInterfaceManual) | С | 2 | там же |
| 8 | Human | **HumaCount 30TS / 80TS** | Labservis | **уточнить** | **уточнить** | **уточнить** | — | нет | С | 3 | [labservis 30TS](https://www.labservis.com/en/3_part_diff_system_humacount_30ts) |
| 9 | Dirui | **BCC-3900** | ASMedical | закрытый (не опубликован) | LAN | Да (каталог) | — | нет | С | 3 | [Dirui catalogue](https://intermedglobals.com/wp-content/uploads/2026/02/DIRUI-Catalogue.pdf) |
| 10 | Orphée | **Mythic 18** | **уточнить** | собственный «C2» | TCP или UDP, прибор — клиент | Нет (только к нам) | SID до 16 символов; кривые; CRC-контрольная сумма | сервисный мануал | В (пилот) | 2 | ТЗ §7.4 |

### 2.2 Биохимия
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 11 | Mindray | **BS-240Pro / BS-240** | Medsol, Medigroup | HL7 v2.3.1, MLLP | TCP, прибор — клиент | Да: QRY^Q02 → QCK^Q02 + DSR^Q03 (нужен сканер штрихкодов на приборе) | OBR-2 — штрихкод, OBR-3 — Sample ID, MSH-16 — тип пробы; ASCII | LIS Interface Manual BS-360E/240Pro | В (пилот) | **MVP** | ТЗ §7.4 |
| 12 | Mindray | **BS-480 / BS-800** | Medsol | HL7 v2.3.1 **или** ASTM E1394-97 | TCP | Да: QRY^Q02 по HL7, запись `Q` по ASTM | Как у BS-240Pro (**уточнить**) | [Host Interface Manual BS-800 V1.0](https://pdfcoffee.com/host-interface-manual-for-bs-800-v10-pdf-free.html) | С | 1 | там же |
| 13 | Abbott | **ARCHITECT c4000 / c8000 / ci** | Albatros | ASTM E1381 / E1394 | RS-232 | Да: `Q` → `O` или отрицательный ответ | Specimen ID в O-3 (**уточнить**); тест в R-3 (номер^имя^разведение) | [ARCHITECT RS-232 interface manual 91407-108](https://yoctobe.com/wp-content/uploads/2025/08/architect1.pdf) | В (Referans, Euromed) | 1 | там же |
| 14 | Abbott | **Alinity c / ci** | Albatros | ASTM (есть и HL7-мануал) | TCP; **прибор — клиент**, одно постоянное соединение | Да: один запрос `Q` за раз | Запрос по Specimen ID | [Alinity ASTM interfacing manual](https://pdfcoffee.com/alinity-interfacing-mannual-astm-pdf-free.html), [HL7 LIS manual (scribd)](https://www.scribd.com/document/925193840/Alinity-HL7-LIS-Manual-80000455-101) | В (Referans, РПЦ) | 1 | там же |
| 15 | Roche | **cobas c 311 / c 501 (cobas 6000)** | Labservis | ASTM E1381 / E1394 | RS-232 (на поле встречается TCP — **уточнить**) | Да: запрос заданий в реальном времени | c501 и e601 могут слать результаты отдельно | [cobas 6000 Host Interface Manual (scribd)](https://www.scribd.com/document/255263723/Cobas-6000-Host-Interface-Manual) | В (тендеры) | 1 | там же |
| 16 | Roche | **cobas c 111** | Labservis | ASTM E1381 / E1394 | RS-232, 9600 8N1, null-modem | Да (режим Host workflow) | — | [c111 Host Interface Manual 2.1](https://www.bikalims.org/downloads/instrument-interface-specifications/rochecobasc111host-interface-manual_2-1_en.pdf/@@download/file) | С | 2 | там же |
| 17 | Roche | **cobas 8000 (c 702)** | Labservis | ASTM или HL7 — **уточнить** | TCP — **уточнить** | Да | — | нет | С | 3 | [labservis products](https://www.labservis.com/az/products) |
| 18 | Siemens | **Atellica Solution (CH / IM), Atellica CI** | AMECO | HL7 v2.5 **или** ASTM E1394-97 | TCP; **соединение открывает LIS** (коннектор — клиент); у ASTM два TCP-соединения | Да: LIS шлёт задания | Кадры ASTM до 247 / 64 000 символов (зависит от версии драйвера) | [Atellica Data Manager LIS Interface Guide](https://doclib.siemens-healthineers.com/rest/v1/view?document-id=973553) | В (НИИ лёгочных) | 2 | там же |
| 19 | Beckman Coulter | **AU480 / AU680** | Triolab | **собственный «Online»**: фикс. поля, STX/ETX, BCC; Class A / Class B (ACK/NAK) | RS-232 | Да: запрос RB/RH/RE | — | [AU680/AU480 Online Specifications](https://studylib.net/doc/28039719/au680-au480-online-specifications) | Н **[регион]** | 3 | там же |
| 20 | Human | **HumaStar 100 / 200** | Labservis | ASTM | Ethernet, режим опроса | Да | — | [каталог Human](https://assets.human.de/assets/public/91_Catalogs/Product_Catalogs/Marketing%20Material/981006_Product_Catalog_EN.pdf) (вторичн.) | С | 3 | там же |
| 21 | Erba | **XL-200 / XL-640** | Ascent | ASTM E1394 / E1381 | RS-232 или TCP | Да | Кадры до 1024 символов (вторичн.) | [XL-640 user manual](https://erbabrasil.com.br/wp-content/uploads/2020/04/Manual-do-Usu%C3%A1rio-Erba-XL-640.pdf) | С | 3 | там же |
| 22 | Snibe | **Biossays 240 Plus / C8** | Imago | **уточнить** | **уточнить** | **уточнить** | — | нет | С | 3 | [imago.az](https://www.imago.az/laboratoriya?lang=en) |

### 2.3 Иммунохимия / ИФА
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 23 | Roche | **cobas e 411** | Labservis | ASTM E1381-91 / E1394-91 | RS-232 полудуплекс, 9600 8N1 (4800/19200), DB-9, кадр 247 байт | Да (запрос по пробе) | — | [e411 Host Interface Manual 2016](https://www.bikalims.org/downloads/instrument-interface-specifications/cobas-e411-host-interface-manual-us-2016.pdf) | В (2 тендера) | 1 | там же |
| 24 | Roche | **cobas e 601** | Labservis | ASTM (cobas 6000) | как №15 | Да | — | как №15 | С | 2 | — |
| 25 | Abbott | **ARCHITECT i1000SR / i2000SR** | Albatros | ASTM E1381 / E1394 | RS-232 | Да: `Q` | — | как №13 | В (Referans) | 1 | [yoctobe ARCHITECT](https://yoctobe.com/wp-content/uploads/2025/08/architect1.pdf) |
| 26 | Beckman Coulter | **UniCel DxI 800 / Access 2** | Triolab | ASTM E1381-95 / E1394-97 | RS-232 (DB-9, 8N1, 9600 по умолчанию) | Да | — | [LIS Vendor Information C03112AF](https://www.beckmancoulter.com/download/file/wsr-228138/C03112AF?type=pdf) | В (Referans) | 1 | там же |
| 27 | Siemens | **IMMULITE 2000 / 2000 XPi** | AMECO | ASTM E1394 / E1381 | RS-232 | Да или нет (оба режима описаны) | — | [IMMULITE 2000 LIS Manual](https://pdfcoffee.com/immulite-2000xpi-lismanual-h-pdf-pdf-free.html) | В (тендер ATU) | 2 | там же |
| 28 | Mindray | **CL-1000i / CL-1200i / CL-900i** | Medaz, Medsol | HL7 и/или ASTM E1394 (вторичн.) | TCP / RS-232 | Да (вторичн.) | **уточнить** по мануалу Mindray | нет публичного | В (тендер ATU) | 1 | [kencare CL-900i](https://www.kencare.co.ke/products/mindray-cl-900i-fully-automated-chemiluminescence-immunoassay-analyzer), [ailaboratorysystem CL-1000i](https://ailaboratorysystem.com/integrations/mindray-cl-1000i-clia-interface) |
| 29 | Snibe | **MAGLUMI 800 / 2000 / X3 / X8** | Imago | ASTM E1394 (800); X3 — HL7 **или** ASTM | RS-232 (9600 8N1) или TCP (порт 5100 — вторичн.) | Да | Записи H/P/O/R/Q/L, разделители `\| \ ^ &` | [Host Interface Manual v1.1](https://pdfcoffee.com/1-host-interface-manual-version-11-pdf-free.html) | С | 1 | там же, [catenix X3](https://www.catenix.com/devices/snibe-maglumi-x3/) |
| 30 | Thermo Fisher | **Phadia 200** (аллергия) | **уточнить** | **уточнить** (обычно через Phadia Prime) | **уточнить** | **уточнить** | — | нет | В (MediClub) | 3 | [mediclub.az](https://www.mediclub.az/az/laboratories) |

### 2.4 Коагулология
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 31 | Sysmex | **CS-2500** (с Siemens) | Spektr Med | ASTM E1394-91 (E1381-95 / 02) | RS-232 или TCP | Да | — | [CS-2500 ASTM Host Interface Spec (scribd)](https://www.scribd.com/document/492142332/CS-2500-ASTM-Host-Interface-Specifications-for-out-of-US-2-00-DXDCM-0900ac6d80e03f8e-1502296444396) | В (Referans) | 1 | там же |
| 32 | Mindray | **C3100 / C3510** | Medaz, Medsol | **уточнить** (HL7?) | **уточнить** | Да (презентация Mindray) | — | нет | В (тендер ATU) | 2 | [ppt-online C3100](https://en.ppt-online.org/1340613) |
| 33 | Stago | **STA Compact Max** | **не найден** | Stago ASTM V3 (LIS2-A2) | RS-232; TCP заявлен, не описан | Да | До 12 тестов в заказе | [Compact Max LIS protocol](https://pdfcoffee.com/compact-max-lis-protocol-pdf-free.html) | Н **[регион]** | 3 | там же |

### 2.5 Газы крови / электролиты
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 34 | Radiometer | **ABL90 FLEX** | Besan MMC | ASTM, ASTM6xx, HL7 v2.2 / v2.5, POCT1-A | RS-232 или TCP | **уточнить** | Для HL7 2.5 нужно ПО ≥ V2.7 MR4: известная путаница ID пациента после обрыва | [ABL90 reference manual](https://s-a-le.nl/wp-content/uploads/2020/01/ABL90-reference-manual.pdf), [FSN HL7](https://laegemiddelstyrelsen.dk/da/udstyr/sikkerhedsmeddelelser/2012/abl90-flex/~/media/7D359C8336EF46EF9E2444CC3B0419DF.ashx) | С | 2 | там же |
| 35 | Werfen | **GEM Premier 5000 / 3500** | Global Business Company | ASTM или HL7 (часто через GEMweb Plus) | TCP | Да (через GEMweb) | — | [GEMweb Plus 500 interface specs (scribd)](https://www.scribd.com/document/687645455/L0000010335-GEMWEB-PLUS-500-V6-0-0-INTERFACE-SPECS-REV-00) | С | 3 | [GEM 5000 flyer](https://www.abacusdx.com/media/IL_Flyer_GEM5000_2018.pdf) |

### 2.6 Моча
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 36 | Mindray | **EU-5600 PRO / EU-5300** | Medsol | HL7 (протокол LabXpert V2.0) | LAN; роль TCP-сервер/клиент настраивается | Да | 3 гистограммы, 2 скатерграммы | [LabXpert protocol (scribd)](https://www.scribd.com/document/981933323/EU-5300Pro-EU-5600Pro-EU8600-EH2090-UA5600-Urine-LabXpert-Lis-Protocol-V2-0-EN) | В (каталог Medsol) | 2 | [medsol EU-5600 PRO](https://medsol.az/en/products/laboratory-54/225) |
| 37 | Mindray | **UA-600T** | Medsol | **уточнить** | только RS-232 | **уточнить** | — | нет | Н | 3 | [mindray UA-600T](https://www.mindray.com/en/products/laboratory-diagnostics/urinalysis/urine-chemistry-analyzer/ua-600-600t) |
| 38 | Sysmex | **UC-3500 / UF-5000 / UN** | Spektr Med | **уточнить** (вероятно ASTM, как у других Sysmex) | **уточнить** | **уточнить** | — | нет | С | 3 | [sysmex distributors](https://www.sysmex-europe.com/company/contacts/distributors/) |
| 39 | Dirui | **H-500 / FUS-серия** | ASMedical | закрытый | **уточнить** | **уточнить** | — | нет | С | 3 | [asmedical Dirui](https://asmedical.az/wp-content/uploads/2025/06/1_Dirui.pdf) |

### 2.7 HbA1c и экспресс-тесты на месте (POCT: CRP, тропонин и др.)
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 40 | Bio-Rad | **D-10** | Labservis | ASTM: LIS1-A (E1381) + LIS2-A (E1394) | RS-232 DB-9 DTE, null-modem; 1200–9600 бод, 7/8 бит | Да | — | [D-10 LIS manual](https://pdfcoffee.com/d-10-lis-manual-pdf-free.html) | С | 2 | там же |
| 41 | Tosoh | **HLC-723 G8 / GX** | Medal.az | **собственный Tosoh**: STX…ETX + BCC, ACK/NAK, EOT; режимы RAW / HI-LEVEL; формат «G8» или «GX FORM» | RS-232 | **уточнить** | Записи фиксированной ширины | [HLC-723 G8 Host connect spec Rev.5](https://default.assets-tosoh-prod.roccommercecloud.com/assets%2F54afe75e50d4b310c8f389caf7b60a94/HLC-723-G8-Host-connect-spec-Rev.5.pdf) | С | 3 | там же |
| 42 | Mindray | **H-120** (HbA1c, ВЭЖХ) | Medsol | **уточнить** | **уточнить** | **уточнить** | — | нет | В (Referans) | 2 | [referans CoLab](https://referansclc.com/services/laborator-ya-xidm-tl-ri/laborator-avadanl-qlar/colab-b-l-m/) |
| 43 | Lifotronic | **H8** (HbA1c) | ASMedical | **уточнить** | **уточнить** | **уточнить** | — | нет | С | 3 | [asmedical.az](https://asmedical.az/) |
| 44 | Wondfo | **Finecare Plus (FS-113 / FS-205?)** | **не найден** | не опубликован | TCP (у нас порт 8001), прибор — клиент | **уточнить** | Номер — в поле Sample ID на приборе | нет | В (пилот) | **MVP (сырой захват)** | ТЗ §8.2 |
| 45 | Boditech | **ichroma II / M2 / M3** | PremiumMed | не опубликован («LIS/HIS compatible») | USB OTG, LAN | **уточнить** | — | нет | С | 3 | [boditech ichroma II](https://www.boditech.co.kr/en/product/instruments/id/4), [premiummed.az](http://premiummed.az/products/product/43) |
| 46 | Getein | **Getein 1100** | **не найден** | HL7-документ существует (scribd); есть и серийный поток «ключ=значение» (вторичн.) | RS-232, Ethernet, Wi-Fi | **уточнить** | — | [Getein 1100 user manual](https://www.mmbiotech.it/wp-content/uploads/2022/01/Getein1100-user-manual.pdf) | Н **[регион]** | 3 | там же |

### 2.8 ПЦР
| # | Производитель | Модель | Дистр. | Протокол | Интерфейс и роль | Двунапр. | Где номер пробы, особенности | Мануал | Ув. | Пр. | Источник |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 47 | Bio-Rad | **CFX96 (Touch)** | Labservis | **файл CSV** (CFX Maestro → Custom Export) | папка или файл | Нет | Колонки: Well, Fluor, Content, Sample, Cq | [Benchling CFX guide](https://help.benchling.com/hc/en-us/articles/31262245574285-Bio-Rad-CFX-Maestro-Software-Configuration-Guide) | В (Минобороны) | 3 | [labservis projects](https://www.labservis.com/en/projects) |
| 48 | DNA-Technology | **DTprime II** | Nesil Group | файл-экспорт — **уточнить** | папка | Нет | — | нет | С | 3 | [nesilgroup.az](https://nesilgroup.az/tr/dtprime-ii.html) |
| 49 | QIAGEN | **Rotor-Gene Q** | **уточнить** | интеграция с LIMS (файлы через AssayManager) | папка | Частично | — | [QIAGEN FAQ](https://www.qiagen.com/us/resources/faq/3596) | Н | 3 | там же |
| 50 | Roche | **cobas 5800** | Labservis | **уточнить** | **уточнить** | **уточнить** | — | нет | С | 3 | [labservis cobas 5800](https://www.labservis.com/en/node/298) |
| 51 | Snibe | **Molecision S6** | Imago | **уточнить** | **уточнить** | **уточнить** | — | нет | С | 3 | [imago.az](https://www.imago.az/laboratoriya?lang=en) |

**Итого:** 51 позиция: 2 в MVP (BS-240Pro, Finecare), 14 — волна 1, 13 — волна 2, 22 — волна 3 и позже.

---

## 3. Выводы для коннектора

1. **Три главных бренда в АЗ по открытым данным:**
   - **Abbott** (ARCHITECT / Alinity — Referans, Bona Dea, Euromed, госпрограммы);
   - **Roche** (cobas — тендеры, Labservis с 2004 г.);
   - **Mindray** (BC-6200 в Referans; CAL 6000, C3100, CL-1200i в тендерах; наш BS-240Pro).

   Следом идут **Sysmex** (XN-550, CS-2500), **Beckman** (DxI 800), **Siemens** (Immulite 2000, Atellica). У дистрибьюторов есть Snibe, Human, Dirui, Erba, Bio-Rad D-10, Radiometer, Werfen, Boditech. Где они реально стоят, публичных данных почти нет.
2. **Протоколы:**
   - **ASTM E1381 / E1394** покрывает большинство «больших» приборов: Abbott, Roche, Sysmex, Beckman DxI, Siemens Immulite, Snibe, Erba, Bio-Rad D-10, Stago;
   - **HL7 v2.3.1** — Mindray и Human 5D; **HL7 v2.5** — Atellica, опционально ABL90;
   - **собственные форматы:** Beckman AU, Tosoh G8/GX, Mythic C2, Dirui, POCT-ридеры;
   - **ПЦР** — файлы.
3. **Транспорт:** много **RS-232** (Roche e411 / c111 / 6000, Architect, DxI, Immulite, D-10, Tosoh, AU), значит, нужен **serial**, в том числе через USB-RS232 адаптер. Есть приборы, где **TCP-сервер — сам прибор** (Mindray BC-6000) или **соединение открывает LIS** (Atellica), значит, нужен **tcp-client**.
4. **Не подтверждено:** присутствие Stago, Sebia, Wondfo, Getein, Urit, Rayto, Zybio, Dymind, Medica в АЗ; протоколы Mindray CAL 6000, C3100, CL-серии, H-120, UA-600T, Snibe Biossays, Dirui, Boditech, Finecare, Phadia, cobas 8000 / 5800.
