# Mikro-Software / Micro-SaaS für einen Schüler in Deutschland (max. 100 €, Stand 26.12.2026)

**Methodenhinweis (wichtig für den Report):** Direkte Seitenabrufe waren in dieser Umgebung durch die Netzwerkeinstellungen blockiert (getestet: developer.chrome.com, community.shopify.dev, shopify.dev, bigideasdb.com, create.roblox.com, vercel.com). Alle Befunde beruhen daher auf Suchergebnis-Auszügen der verlinkten Seiten, nicht auf vollständig gelesenen Seiten. Preise und Bewertungszahlen sind Momentaufnahmen und vor einer Entscheidung auf der Originalseite zu prüfen. "SCHÄTZUNG" = eigene Annahme ohne Quelle.

## 1. Plattformen mit eingebauter Distribution: Regeln, Gebühren, Überfüllung

### Takeaway
Die Einstiegsgebühren sind gering (0-19 $), aber 2026 haben fast alle Plattformen auf eine Flut neuer Einreichungen reagiert: mit Slots, Installations-Schwellen, Ausweispflicht. "Im Store sein" ist kein Vertriebsvorteil mehr, die meisten neuen Einträge bekommen kaum Nutzer.

### Cited Findings
**Shopify**
- Einmalig 19 $ je Partner-Konto; 0 % auf die erste 1 Mio. $ Lebenszeitumsatz (ab 1.1.2025 gezählt), danach 15 % — [Shopify Revenue Share](https://shopify.dev/docs/apps/launch/distribution/revenue-share)
- Neue Regel "build, grow, then expand": Jede bestehende App braucht mindestens 10 Installationen auf voll zahlenden Shops, bevor eine weitere App gelistet werden darf; bei wiederholter Ablehnung steigende Wartezeiten — [Shopify Changelog](https://shopify.dev/changelog/posts/shopify-app-store-submission-requirements-build-grow-then-expand)
- Apps ohne Installation nach sechs Monaten werden automatisch entfernt — [Shopify Dev Community](https://community.shopify.dev/t/updates-to-app-store-submission-requirements-build-grow-then-expand/39596)
- Shopify spricht von mehr Einreichungen als je zuvor — [Shopify Dev Community](https://community.shopify.dev/t/longer-app-store-review-times-what-you-need-to-know/31728?page=4)

**Chrome Web Store**
- 5 $ einmalige Registrierung — [Chrome Developer Blog](https://developer.chrome.com/blog/cws-role-expansion-developer-dashboard)
- 2026: deutlicher Anstieg der Einreichungen, monatliche Entwicklerregistrierungen im letzten Jahr mehr als verdoppelt; neues Limit von standardmäßig zwei Erweiterungs-Slots je Publisher (Erhöhung beantragbar) — [Chrome Developer Blog](https://developer.chrome.com/blog/cws-review-updates-2026)
- Bestandszahlen widersprechen sich: ca. 111.933 aktive Erweiterungen — [AboutChromebooks](https://www.aboutchromebooks.com/chrome-extension-ecosystem/); dagegen 289.967 — [chrome-stats](https://chrome-stats.com/user-counts/user-10000000). Nicht als harte Zahl verwenden.

**WordPress.org**
- Ca. 500 Einreichungen pro Woche (Juni 2026); Warteschlange im April bei rund 1.050, danach fast abgebaut — [WordPress Plugins Team, Juni 2026](https://make.wordpress.org/plugins/2026/06/13/update-on-the-status-of-the-team-june-2026/)
- Zum Vergleich: ca. 150/Woche im Jahr davor, ca. 330/Woche Ende 2025 — [WordPress Plugins Team, Jahresrückblick 2025](https://make.wordpress.org/plugins/2026/01/07/a-year-in-the-plugins-team-2025/)
- 25.046 Plugins (30,2 % des Verzeichnisses) kamen 2026 neu dazu (Auswertung der API durch Dritte) — [FourWeekMBA](https://fourweekmba.com/ai-wordpress-added-25046-plugins-in-2026-30-of-its-directory/)
- Median-Plugin ca. 20 aktive Installationen, ca. 35 % haben null (Drittanbieter, Juni 2026) — [profitable.app](https://profitable.app/wordpress-plugins/stats)
- Teilstichprobe: Von 239 lange genug beobachteten neuen Plugins der Nische "KI-Besucher/AI-Visitor" hatten nur ca. 16 % acht Wochen nach Start 10+ Installationen, laut Autor etwa wie bei anderen neuen Plugins — [Elementor](https://elementor.com/blog/wordpress-ai-plugin-growth/)

**Roblox Creator Store (Studio-Plugins)**
- Verkauf in USD, Mindestpreis 4,99 $, Maximum 249,99 $; 13-17-Jährige können verkaufen, wenn ein Elternteil/Erziehungsberechtigter (18+) zustimmt und im Stripe-Formular eingetragen wird; Ausweisprüfung nötig — [Roblox Creator Docs](https://create.roblox.com/docs/production/creator-store)
- Auszahlungsanteil widersprüchlich: "90 % nach 10 % Steuer/Gebühr" — [DevForum-Ankündigung](https://devforum.roblox.com/t/creator-store-buy-and-sell-plug-ins-with-real-world-currency/2923445); "100 % der Nettoerlöse / nur Steuern und Zahlungsgebühren" — [Roblox Docs](https://create.roblox.com/docs/production/earning-on-roblox)
- Seit 26.8.2026 verschärfte Publikationsregeln wegen hohem täglichen Spam-Volumen (Alters-/ID-Check, 2FA für Verkäufer) — [DevForum](https://devforum.roblox.com/t/new-requirements-to-publish-to-the-creator-store/4820095)

**Weitere**
- Discord: Team-Inhaber muss für Monetarisierung über 18 sein; Auszahlung erst ab 100 $ — [Discord Docs](https://docs.discord.com/developers/monetization/enabling-monetization), [Discord Support](https://support-dev.discord.com/hc/articles/17299902720919). Für Minderjährige direkt ungeeignet.
- Figma: 15 % Gebühr; neue Verkäufer bezahlter *Dateien* werden derzeit nicht zugelassen — [Figma Help](https://help.figma.com/hc/en-us/articles/12067637274519-About-selling-Community-resources). Zu Plugins gibt es widersprüchliche Forenaussagen — [Figma Forum](https://forum.figma.com/ask-the-community-7/how-do-i-become-an-approved-seller-for-paid-plugins-56625)
- Obsidian: Bezahl-Plugins erlaubt (externe Lizenzschlüssel, keine eigene Zahlungsabwicklung); Obsidian nennt selbst Coding-Agenten als Grund der wachsenden Review-Schlange — [Obsidian Blog 2026](https://obsidian.md/blog/future-of-plugins/)
- Google Forms Add-ons: allein für "volle Optionen ausblenden" existieren viele, teils geklonte Einträge — z. B. [Choice Eliminator](https://workspace.google.com/marketplace/app/choice_eliminator/419557216711), [Form Choice Limiter](https://workspace.google.com/marketplace/app/form_choice_limiter/919524732132?pann=b), [Choice Limiter](https://workspace.google.com/marketplace/app/choice_limiter/291782171992)

### Inferences
- KI-Coding hat *Bauen* entwertet, nicht *Vertrieb*. Vorteil entsteht nur durch Nischenzugang (Schule, Verein, Roblox-Community), nicht durch Code.
- Shopify-Strategie "viele kleine Apps" ist durch die 10-Installationen-Regel praktisch tot.

### Gaps
- Atlassian, monday, Raycast, Notion: keine belastbaren aktuellen Konditionen gefunden, nicht bewertet.
- Keine Verkaufsstatistik je Roblox-Plugin gefunden. Mindestalter bei Shopify Partner nicht geprüft.

## 2. Unabhängige Daten zu Einnahmen und Scheitern

### Takeaway
Verifizierte Daten zeigen extreme Schieflage: wenige Gewinner, Median nahe null bis ca. 145 $/Monat, und das bereits nur unter Projekten *mit* Umsatz. Ein Nettoverdienst von wenigen hundert Euro im ersten Jahr wäre ein überdurchschnittliches Ergebnis (Einschätzung).

### Cited Findings
- RevenueCat 2026 (Datenbasis über 115.000 Apps, über 16 Mrd. $ Umsatz) — [RevenueCat](https://www.revenuecat.com/state-of-subscription-apps)
- Anteil neuer Apps über 1.000 $/Monat: 19 % (2024), 17 % (2025) — [9to5Mac zu RevenueCat](https://9to5mac.com/2026/03/04/new-report-looks-into-the-sustainability-of-the-subscription-app-market-for-2026/). Vorsicht: Der Report enthält nur Apps über Mindestschwellen bei Installationen/Umsatz, überschätzt also die Quote aller Starter.
- Neue Abo-Apps pro Monat: ca. 2.000 (Jan 2022) auf ca. 14.700 (Jan 2026); Apps ab Start 2025 erzielen nur 3 % des Abo-Umsatzes, Apps von vor 2020 noch 69 % — [PPC Land zu RevenueCat](https://ppc.land/ai-apps-earn-41-more-per-user-but-churn-30-faster-revenuecat-finds/)
- KI-Apps verdienen 41 % mehr pro Nutzer, verlieren aber 30 % schneller Kunden — [PPC Land](https://ppc.land/ai-apps-earn-41-more-per-user-but-churn-30-faster-revenuecat-finds/)
- Älterer Wert (2024): Median-App nach 12 Monaten unter 50 $/Monat; Top 5 % verdienen ca. 200-mal so viel wie das unterste Viertel — [TechCrunch](https://techcrunch.com/2024/03/12/most-subscription-mobile-apps-dont-make-money-new-report-shows/); 2026 nennt RevenueCat einen Abstand von 400-fach — [RevenueCat Blog](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026)
- TrustMRR (zahlungsanbieter-verifizierte Umsätze), Drittauswertung: Median-MRR 145 $ bei 3.787 Startups *mit Umsatz*, Durchschnitt 4.682 $ — [BigIdeasDB](https://bigideasdb.com/trustmrr-saas-revenue-benchmarks-2026). Eine andere Seite desselben Anbieters nennt ca. 7 $ Median — [BigIdeasDB](https://bigideasdb.com/revenue-intelligence-landing). Rohdaten verifiziert, Auswertung nicht; Selbstauswahl der Teilnehmer.
- WordPress: Barn2 (etablierter Anbieter, Eigenangabe) meldet 17,8 % weniger Neuverkäufe; leicht ersetzbare Plugins besonders betroffen — [Barn2 Jahresbericht 2025](https://barn2.com/blog/2025-year-in-review/)
- Umfrage unter 33 Plugin-Firmen: 80 % mit gleichbleibenden oder sinkenden Verkäufen (sekundär berichtet, kleine Stichprobe) — [JK Dev Studio](https://jkdevstudio.com/plugin-sales-did-not-drop/)

### Inferences
- Verifiziert: RevenueCat, einzelne TrustMRR-Profile. Nur Behauptung: Indie-Hacker-Posts, Forenaussagen, Anbieterseiten.
- Zahlung pro Anlass/Jahr an Institutionen passt für einen Schüler besser als 5-€-Monatsabos an Privatleute.

### Gaps
- Kein aktueller MicroConf-, Stripe- oder Freemius-Report mit Median-Umsätzen gefunden.

## 3. Kosten, Zahlungen und Haftung

### Takeaway
Technisch sind 20-60 € realistisch; der eigentliche Engpass sind Volljährigkeitsregeln bei Tools und Zahlungen sowie Haftung. Ein lokal laufendes Tool ohne Server und ohne personenbezogene Daten ist die klar beste Architektur.

### Cited Findings
- Vercel Hobby ist nur für nicht-kommerzielle, persönliche Nutzung; kommerziell braucht Pro oder Enterprise — [Vercel Fair Use](https://vercel.com/docs/v2/platform/fair-use-policy), [Vercel Terms](https://vercel.com/terms)
- Cloudflare Workers Free: 100.000 Anfragen/Tag, 10 ms CPU je Anfrage — [Cloudflare Limits](https://developers.cloudflare.com/workers/platform/limits)
- Claude: laut Verbraucher-AGB mindestens 18 Jahre — [Anthropic Consumer Terms (Archiv)](https://www.anthropic.com/legal/archive/71085c3c-857c-464d-8075-ae918f0e5555). **Ein minderjähriger Schüler darf also kein eigenes Claude-Konto führen.** Claude Pro in Deutschland ca. 21-22 €/Monat (Drittquelle) — [SSD Nodes](https://www.ssdnodes.com/learn/lang/de/claude-pro-and-max-in-germany-what-you-pay)
- ChatGPT: ab 13, unter 18 mit Erlaubnis der Eltern — [OpenAI Terms](https://www.openai.com/terms); für Europa separat prüfen — [OpenAI EU Terms](https://openai.com/policies/eu-terms-of-use/)
- Stripe: unter 18 muss ein gesetzlicher Vertreter Kontoinhaber werden, bevor Zahlungen/Auszahlungen gehen — [Stripe Support](https://support.stripe.com/questions/age-requirement-to-create-a-stripe-account)
- Paddle und Lemon Squeezy: ca. 5 % + 0,50 $ je Transaktion — [Freemius-Vergleich](https://freemius.com/blog/payment-processing-fees/), [Dev.to](https://dev.to/jettfu/stripe-vs-paddle-vs-lemon-squeezy-fee-comparison-2026-2c77). Lemon Squeezy nimmt laut Drittquellen seit 16.11.2026 keine neuen Shops an und stellt Zahlungen zum 31.3.2027 ein — [Übersicht](https://resources.rework.com/tools/billing-revenue/best-lemon-squeezy-alternatives), [Freemius](https://freemius.com/lemon-squeezy-alternative/). **Viele alte Anleitungen sind damit überholt.**
- Neues Produkthaftungsrecht seit 9.12.2026, Software gilt als Produkt; Ausnahme nur für freie/Open-Source-Software außerhalb einer Geschäftstätigkeit; Haftung nicht vorab ausschließbar — [IHK Köln](https://www.ihk.de/koeln/hauptnavigation/recht-steuern/neues-produkthaftungsrecht-ab-dezember-2026-7219976), [IHK Oldenburg](https://www.ihk.de/oldenburg/geschaeftsfelder/rechtundsteuern/beratung-recht/geschaefte-online-offline/produkthaftung-7273414), [IHK Frankfurt](https://www.frankfurt-main.ihk.de/recht/uebersicht-alle-rechtsthemen/vertragsrecht-und-e-commerce-recht/uebersicht/neue-regelungen-zur-produkthaftung-2026-7177184)
- Cyber Resilience Act: Meldepflicht für ausgenutzte Schwachstellen seit 11.9.2026, volle Anwendung ab 11.12.2027 — [Handelskammer Hamburg](https://www.handelskammer-hamburg.de/innovation-neue-maerkte/digitalisierung/cyber-resilience-act-start-der-meldepflicht-ab-dem-11-september-2026-7170412); keine generelle KMU-Ausnahme — [IHK Schwaben](https://www.ihk.de/schwaben/produktmarken/digitalisierung/it-sicherheit/cyber-resilience-act-pflichten-hersteller-6951410)

### Inferences
- Muster-Budget (SCHÄTZUNG): Domain 10-20 €/Jahr, statisches Hosting 0 €, Gewerbeanmeldung ca. 20-60 € je Gemeinde, ggf. 1 Monat KI-Abo über Eltern/erlaubtes Konto ca. 22 €. Summe ca. 50-100 €. Laufend ca. 1-3 €/Monat ohne KI-Abo.
- Verkauf als Datei/Web-App ohne Login: keine Verfügbarkeitszusage, kein Kundendaten-Leck, Support nachmittags per E-Mail (Zusage z. B. "innerhalb von 2 Werktagen").
- Ausschluss: Tagespflege, Fahrschul-, Nachhilfe- oder Musikschulverwaltung in der Cloud (Kinder-, Gesundheits-, Zahlungsdaten), Buchungssysteme (Uptime), Kasse/GoBD, Rechtstexte.

### Gaps
- Ob Cloudflare Free kommerzielle Nutzung ausdrücklich erlaubt, wurde nicht belegt. Vor Start AGB prüfen.
- Mindestalter bei Paddle/Freemius nicht gefunden. Anwendbarkeit des CRA auf rein webbasierte Tools ist einzelfallabhängig.
- Ob das ProdHaftG reine Datenverluste bei beruflicher Nutzung erfasst, nicht geklärt.

## 4. Konkrete Ideen im Härtetest

### Takeaway
Keine Idee ist eine unbesetzte Goldgrube. Am besten passen (1) ein lokales Projektwahl-Zuteilungstool für Schulen mit Einmalpreis und (2) ein spezialisiertes Roblox-Studio-Plugin; (3) Spielplan-Widgets für kleinere Sportarten sind die größte erkennbare Lücke, hängen aber an Datenrechten. Vier weitere geprüfte Ideen sind schwach bis abzulehnen.

### Cited Findings

#### Idee 1: "Projektwahl offline" - Zuteilung für Projektwoche, AGs, Wahlkurse
- **Zielgruppe:** Koordinierende Lehrkräfte und SV an weiterführenden Schulen. **Produkt:** Browser-Tool, das lokal eine Excel/CSV (Schüler-Kürzel, 3 Wünsche, Kapazität, Klassenstufe) einliest, optimal verteilt, Listen exportiert. Keine Daten verlassen den Rechner.
- **Problembeleg:** Lehrkraft sucht AG-Wahl mit drei Wünschen, externes Programm koppelt nicht mehr; andere Schulen behelfen sich mit Forms/Excel — [SVWS-Forum NRW](https://schulverwaltungsinfos.nrw.de/svws/forum/viewtopic.php?t=5799); weitere Threads: [Programm für AG-Wahlen](https://schulverwaltungsinfos.nrw.de/svws/forum/viewtopic.php?t=3875), [Lehrerforen](https://www.lehrerforen.de/thread/34058-einwahl-der-sch%C3%BCler-in-projektwoche/?postID=294273), [Apfeltalk: Excel-Solver als Notlösung](https://www.apfeltalk.de/community/threads/projektwoche-zuordnung-der-schuelerinnen.133938/). Teilweise alt (2012-2024).
- **Konkurrenz:** Schülerwahl.com ab 249 €/Jahr je Schule — [Schülerwahl](https://schuelerwahl.com/projektwoche); [quaestio24](https://quaestio24.de/) (laut Forum ein Jahr Test kostenlos, danach Preis nicht gefunden); [PROWO](https://prowo-software.de/); projekt-wahl.de (AVV von Juli 2026, also aktiv) — [AVV](https://projekt-wahl.de/avv.pdf); Feripro (kostenpflichtig) — [svtipps](https://svtipps.de/grossprojekte/projekttage/organisations-team/). Kostenlos: Moodle "Fair Allocation" — [Moodle Docs](https://docs.moodle.org/502/en/Ratingallocate), Wahltool im Schulportal Hessen — [Schulportal Hessen](https://info.schulportal.hessen.de/das-sph/sph-paedorg/wahltool/), altes Programm pzt (2014) — [pzt](http://www.sjb.rv.bw.schule.de/schule/lehrer/ku/soft/pzt/pzt.htm)
- **Verdikt Überfüllung:** mittel bis hoch (mindestens 8 Lösungen), aber bewiesene Zahlungsbereitschaft und Preislücke zwischen 0 € (umständlich) und 249 €/Jahr.
- **Startkosten:** ca. 30-80 € (SCHÄTZUNG). **Monatlich:** ca. 1-3 € (SCHÄTZUNG).
- **Preis (Vorschlag, SCHÄTZUNG):** gratis bis 60 Schüler; 39 € je Durchgang oder 79 €/Schuljahr auf Rechnung.
- **Rechenbeispiel (keine Prognose):** 25 Schulen x 79 € = 1.975 €/Jahr; 100 Schulen = 7.900 €/Jahr.
- **Skalierung:** Österreich/Schweiz, Wahlpflichtkurse, Workshops, Sportfeste, Berufsmessen, Ferienprogramme; gleiche Zuteilungslogik.
- **Größtes Risiko:** langsame Schul-Beschaffung, Saisonalität, kostenlose Landesportale; Fehler bei Zuteilung wirkt sich auf die ganze Schule aus (Prüfprotokoll nötig).
- **Kill-Kriterium:** Nach 40 persönlich angeschriebenen Schulen in 6 Wochen weniger als 5 Testläufe oder 0 Zahlungszusagen.

#### Idee 2: Roblox-Studio-Plugin "UI-Sprach- und Überlauf-Check"
- **Zielgruppe:** kleine Roblox-Studios/Solo-Entwickler. **Produkt:** scannt ein ScreenGui, simuliert lange Übersetzungen (z. B. Deutsch) und Gerätegrößen, meldet abgeschnittenen Text, behebt per Klick.
- **Beleg/Konkurrenz:** UI-Prüfer werden bereits bezahlt angeboten: Device Ready UI 5,99 $, UI Responsive Checker Pro 4,99 $, daneben kostenlose Checker — [Creator Store UI-Kategorie](https://create.roblox.com/store/category/plugins/user-interface); kostenloser AutoUIScaler — [DevForum](https://devforum.roblox.com/t/autouiscaler-free-ui-plugin/4662575); [Responsive UI Builder, kostenlos](https://devforum.roblox.com/t/responsive-ui-builder-free-plugin/4153928). Ein ausdrücklicher Übersetzungs-Überlauf-Test wurde in den Treffern nicht gefunden, das beweist keine Lücke.
- **Verkaufssignal (Selbstauskünfte):** 7 Verkäufe in 11 Tagen; andere berichten 2-5/Tag vor der USD-Umstellung — [DevForum](https://devforum.roblox.com/t/creator-store-buy-and-sell-plug-ins-with-real-world-currency/2923445?page=31). Auszahlungsprobleme kommen vor — [DevForum Bug](https://devforum.roblox.com/t/creator-store-earnings-not-being-paid-out-despite-available-balance/4887569)
- **Startkosten:** ca. 0 € Plattform plus ggf. Gewerbe (SCHÄTZUNG). **Monatlich:** 0 €. **Preis:** Einmalkauf 4,99-14,99 $ (Vorschlag).
- **Rechenbeispiel (keine Prognose):** 20 Verkäufe/Monat x 9,99 $ x 90 % = ca. 180 $/Monat vor Steuern.
- **Verdikt:** hoch umkämpft, dafür geringste Hürden für 13-17-Jährige und Distribution vorhanden. **Skalierung:** Plugin-Suite; Einmalkäufe ohne wiederkehrenden Umsatz.
- **Risiko:** kostenlose Kopien, KI baut es nach, Abhängigkeit von Roblox. **Kill:** Unter 200 Installationen der Gratisversion oder unter 10 Käufe 60 Tage nach DevForum-Start.

#### Idee 3: Spielplan-/Tabellen-Widget für Vereinswebsites (Handball, Tischtennis, Tennis; nuLiga)
- **Zielgruppe:** ehrenamtliche Webmaster kleiner Vereine. **Produkt:** gepflegtes WordPress-Plugin plus Embed-Code.
- **Problembeleg:** vorhandenes Plugin wp-nuliga ist ca. 5 Jahre alt, Caching deaktiviert, Einbau manuell — [GitHub wp-nuliga](https://github.com/mjasny/wp-nuliga); Nutzer kommt mit der Installation nicht weiter — [nuTab Issue 24](https://github.com/harald-herberth/nutab/issues/24); Basis [nuTab](https://github.com/harald-herberth/nutab) ist kostenlos; auch Verbände bauen eigene Caching-Lösungen — [KFV Handball MOL](https://www.kfv-handball-mol.de/einbinden-von-ansetzungen-und-tabellen-aus-nuliga/)
- **Konkurrenz:** kostenlose Alt-Skripte; TTLive-Plugin für ein anderes Tischtennis-System — [TTLive](https://ta.wordpress.org/plugins/ttlive/). Kein gepflegtes kommerzielles nuLiga-Plugin gefunden (nur Suche, nicht erschöpfend).
- **Startkosten:** ca. 30-80 €; **monatlich** ca. 1-5 € (SCHÄTZUNG). **Preis (Vorschlag):** gratis Basis, 29 €/Jahr je Verein.
- **Verdikt:** wenig umkämpft. **Skalierung:** weitere Sportarten, Social-Media-Grafiken aus Spielplänen.
- **Größtes Risiko:** Nutzungsrecht an Ligadaten ungeklärt (Datenbankrecht/AGB); nuLiga-Bedingungen nicht auffindbar. Spielernamen, auch von Minderjährigen, ausschließen. Bricht bei jeder Layout-Änderung.
- **Kill:** Keine schriftliche Erlaubnis bzw. Schnittstelle vom Betreiber/Verband innerhalb von 4 Wochen: nicht bauen.

#### Idee 4: Lokaler Noten-Splitter für Blasorchester/Chöre
- **Zielgruppe:** Notenwarte. **Produkt:** Desktop/Browser-Tool, das einen Sammel-Scan lokal nach Stimmen trennt und benennt; Einmalkauf.
- **Problembeleg:** Fallstudie eines Blasorchesters: Stimmen liegen oft hintereinander in einer Datei, für Einzelgebrauch unhandlich — [Balke/Maiworm 2023](https://audiolabs-erlangen.com/content/05_fau/assistant/00_balke/01_publications/2023_BalkeM_DigitalesNotenarchiv_GI.pdf)
- **Konkurrenz:** [NotenMeister](https://www.notenmeister.de/de/) gratis bis 50 Stücke, ca. 29-33 €/Jahr (Seite widersprüchlich); [notenarchiv.com](https://notenarchiv.com/) 99 €/Jahr bzw. 9,90 €/Monat mit KI-Instrumentenerkennung; [SoftNote](https://www.softnote.de/home-v2/) 39,95 €/Jahr (Web); [Melodistic](https://melodistic.com/de/noten-nach-stimmen) gratis bis 20 Musiker, ab 100 €/Jahr bis 60 Mitglieder; [OPS](https://www.ops-music.com/de/musikverein-software)
- **Startkosten** 30-80 €, **monatlich** 1-3 € (SCHÄTZUNG). **Preis (Vorschlag):** 29 € einmalig.
- **Verdikt:** Archiv-Software gut versorgt; nur der Splitter als Einzelfunktion ist evtl. offen. **Skalierung:** begrenzt, international möglich. **Risiko:** Funktion wird von Archiv-Anbietern mitgeliefert; Urheberrecht an Noten (nur lokal, keine Tauschfunktion). **Kill:** Unter 85 % richtige Trennung bei 20 echten Scans oder keine 3 von 15 Vereinen zahlen.

#### Idee 5: Shopify-Pfand/Mehrweg-Rückgabe für Getränke- und Hofläden
- **Problembeleg:** 2-Sterne-Rezension bei BB Pfand: Leergut-Rückgabe nicht möglich — [BB Pfand Reviews](https://apps.shopify.com/bb-pfand/reviews); Händlerfrage — [Shopify Community](https://community.shopify.com/t/mehrweg-pfand-in-shopify-pos/231470/1)
- **Konkurrenz:** [BB Pfand](https://apps.shopify.com/bb-pfand) gratis / 15 $ (nur 6 Bewertungen), [FeeFlex](https://apps.shopify.com/fee-flex) ab 4,99 $, [PfandPilot](https://apps.shopify.com/pfandpilot), [Dime](https://apps.shopify.com/depositly) bereits mit Rückgabe-Ablauf, [Canteen](https://apps.shopify.com/canteen)
- **Startkosten** 19 $ plus ca. 30-60 €; **monatlich** ca. 5-25 €, da Server nötig (SCHÄTZUNG). **Preis:** 5-15 $/Monat.
- **Verdikt:** kleine Nische, schon mindestens 5 Apps, wenige Bewertungen sprechen für wenig Nachfrage. **Risiko:** Checkout-Fehler treffen fremden Umsatz, Uptime-Pflicht während der Schulzeit. **Skalierung:** EU-Länder. **Kill:** Keine 5 Händler mit Zusage vor dem ersten Code. **Empfehlung: nicht als Start.**

#### Idee 6: Helferplan für Vereins-/Schulfeste
- **Konkurrenz:** Helferstube pauschal 19 € je Event, unbegrenzt Helfer — [Capterra](https://www.capterra.com/p/10047944/Helferstube/); [Helfereinsatz](https://www.capterra.com.de/software/1109386/Helfereinsatz); [Helferplanung.app](https://www.producthunt.com/products/helferplanung-app); Vereinsplaner ab 8,25 €/Monat laut OMR — [OMR](https://omr.com/de/reviews/product/vereinsplaner); gratis Excel-Vorlage — [Verbandsbüro](https://www.verbandsbuero.de/helferplan-excel-vereinsfest/)
- **Startkosten** 30-80 €, **monatlich** 1-10 € (SCHÄTZUNG); **Preis** kaum über 19 €/Event durchsetzbar.
- **Verdikt:** gut versorgt; speichert Namen/Telefonnummern, muss am Eventtag laufen. **Skalierung** gering. **Kill:** sofort, falls kein klarer Unterschied zu 19 €/Event. **Empfehlung: ablehnen.**

#### Idee 7: CAMT.053-zu-MT940-Konverter für alte Vereins-/Buchhaltungssoftware
- **Problembeleg:** Sparkasse schaltete MT940/MT942 zum 23.11.2025 ab — [Sparkasse Nürnberg](https://www.sparkasse-nuernberg.de/fi/home/produkte/banking-und-software/weitere-services/formatabkuendigung.html); nachgelagerte Software brauchte weiter MT940 — [Sparkasse Oberland](https://www.sparkasse-oberland.de/content/dam/myif/spk-oberland/work/dokumente/pdf/ebics/Oberland_Anleitung-SFirm%20-%20CAMT%20nach%20MT%20Export.pdf?n=true)
- **Konkurrenz:** kostenlos im Browser — [smartkontoauszug.de](https://smartkontoauszug.de/blog/mt940-abschaltung); [camt-to-mt940.de](https://camt-to-mt940.de/); [CKonverter](https://ckonverter.de/CKonverter/ckonverter_doc.php); SFirm selbst
- **Startkosten** 20-60 €, **monatlich** 1-3 € (SCHÄTZUNG); **Preis** praktisch 0 € wegen Gratis-Konkurrenz.
- **Verdikt:** echtes Problem, aber Zeitfenster vorbei. **Risiko:** Buchungsfehler. **Skalierung** gering. **Kill:** erfüllt. **Empfehlung: ablehnen.**

### Weitere geprüfte und verworfene Nischen
- **EU-Widerrufsbutton (Shopify), Pflicht seit 19.6.2026:** mindestens 9 Apps, meist mit Gratisplan; eine mit 250 Bewertungen — [Widerrufbutton](https://apps.shopify.com/widerrufbutton), [Rückruf](https://apps.shopify.com/widerrufsbutton-2), [e-Widerruf 9,90 $](https://apps.shopify.com/e-widerruf), [EU Widerrufsbutton Pro](https://apps.shopify.com/eu-widerrufsbutton-1) (Bewertungszahl in Suchauszügen widersprüchlich: 45 bzw. 1.392).
- **Gewährleistungs-/GARAN-Label, Pflicht seit 27.9.2026** — [IHK Bremen](https://www.ihk.de/bremen-bremerhaven/branchen/handel/gewaehrleistungslabel-und-garan-label-werden-pflicht-7189538): bereits Apps ab 3 $/Monat mit 0 Bewertungen — [EU-Label GARAN](https://apps.shopify.com/eu-label), [EU Warranty Label](https://apps.shopify.com/eu-gewaehrleistungslabel). Zeigt: Selbst brandneue Pflichten sind sofort besetzt.
- **Kleingartenvereine (Wasser/Strom-Abrechnung):** entgegen der Vermutung gut versorgt: [Kleingartenverein24](https://kleingartenverein24.de/preise) 15 €/Monat bis 100 Parzellen, [Vernity](https://vernity.de/kleingartenverein-software) gratis/29 € Monat, [KGV Apps](https://kgvapps.de/) 1 € je Parzelle/Monat, [KleingartenAssist](https://ahitsolutions.de/kleingartenassist.html) 1.099 € einmalig, [Gartenbund](https://www.gartenbund.de/)
- **Imker-Stockkarte/Bestandsbuch:** viele Gratis-Apps, z. B. [Imkado](https://apps.apple.com/de/app/id6742658888), [Beeirol](https://apps.apple.com/us/app/beeirol/id6480052321)
- **Ferienwohnungs-Gästemappe:** in Vermietungssoftware enthalten — [Smoobu](https://www.smoobu.com/de/digitale-gaestemappe-ferienwohnung/); Hostfully gratis für einen Guide — [Hostfully](https://www.hostfully.com/de/preise/digitale-reisefuehrer/)
- **Privat-Musiklehrer/Nachhilfe:** My Music Staff ab 16,95 $/Monat — [Software Advice](https://www.softwareadvice.de/software/323467/my-music-staff); dazu Daten von Minderjährigen
- **LMIV/Nährwert-Apps (Shopify):** besetzt, z. B. [LMIV Assistent DACH](https://apps.shopify.com/lmiv-assistant-dach), [Etiqi 19 $](https://apps.shopify.com/etiqi); Falschangabe bei Allergenen wäre gefährlich

### Inferences
- **Rangfolge (eigenes Urteil):** 1 Projektwahl offline; 2 Roblox-Plugin; 3 nuLiga-Widget (nur mit Erlaubnis); 4 Noten-Splitter; 5 Pfand; 6 Helferplan; 7 CAMT.
- Idee 1 nutzt den einzigen unfairen Vorteil eines Schülers: Zugang zu Schulen und erlebtes Problem. Zuerst an der eigenen Schule gratis testen, Referenz holen, dann verkaufen.
- Vorgehen: erst Gespräche/Vorbestellungen, dann Code. "Offline und ohne personenbezogene Daten" ist zugleich Verkaufsargument und Haftungsbremse.
- Ehrliches Fazit: Micro-Software ist für 100 € startbar, aber wahrscheinlicher Ausgang im ersten Jahr ist 0 bis wenige hundert Euro (SCHÄTZUNG, gestützt auf Medianwerte in Abschnitt 2).

### Gaps
- Preise von quaestio24, PROWO, projekt-wahl.de und SK-Projekt nicht gefunden; unbedingt vor Start prüfen, denn eine billige Alternative würde den Preisvorteil von Idee 1 zerstören.
- Keine Daten zur Zahl zahlender Schulen oder zu Suchvolumen gefunden.
- Fahrschulen, Tagespflege und Handwerker nicht im Detail recherchiert; Ausschluss von Tagespflege/Fahrschule erfolgt wegen Datensensibilität bzw. Betriebspflichten, nicht wegen Konkurrenzdaten.
