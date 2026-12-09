import type {
  DesignSystemSummary,
  PromptTemplateSummary,
  SkillSummary,
} from '../types';
import type { Locale } from './types';
import {
  FR_DESIGN_SYSTEM_CATEGORIES,
  FR_DESIGN_SYSTEM_SUMMARIES,
  FR_PROMPT_TEMPLATE_CATEGORIES,
  FR_PROMPT_TEMPLATE_COPY,
  FR_PROMPT_TEMPLATE_TAGS,
  FR_SKILL_COPY,
} from './content.fr';
import {
  RU_DESIGN_SYSTEM_CATEGORIES,
  RU_DESIGN_SYSTEM_SUMMARIES,
  RU_PROMPT_TEMPLATE_CATEGORIES,
  RU_PROMPT_TEMPLATE_COPY,
  RU_PROMPT_TEMPLATE_TAGS,
  RU_SKILL_COPY,
} from './content.ru';
import {
  ZH_CN_DESIGN_SYSTEM_CATEGORIES,
  ZH_CN_DESIGN_SYSTEM_SUMMARIES,
  ZH_CN_PROMPT_TEMPLATE_CATEGORIES,
  ZH_CN_PROMPT_TEMPLATE_COPY,
  ZH_CN_PROMPT_TEMPLATE_TAGS,
  ZH_CN_SKILL_COPY,
} from './content.zh-CN';
import {
  JA_DESIGN_SYSTEM_CATEGORIES,
  JA_DESIGN_SYSTEM_SUMMARIES,
  JA_PROMPT_TEMPLATE_CATEGORIES,
  JA_PROMPT_TEMPLATE_COPY,
  JA_PROMPT_TEMPLATE_TAGS,
  JA_SKILL_COPY,
} from './content.ja';
import {
  ID_DESIGN_SYSTEM_CATEGORIES,
  ID_DESIGN_SYSTEM_SUMMARIES,
  ID_PROMPT_TEMPLATE_CATEGORIES,
  ID_PROMPT_TEMPLATE_COPY,
  ID_PROMPT_TEMPLATE_TAGS,
  ID_SKILL_COPY,
} from './content.id';
import {
  ES_ES_DESIGN_SYSTEM_CATEGORIES,
  ES_ES_DESIGN_SYSTEM_SUMMARIES,
  ES_ES_PROMPT_TEMPLATE_CATEGORIES,
  ES_ES_PROMPT_TEMPLATE_COPY,
  ES_ES_PROMPT_TEMPLATE_TAGS,
  ES_ES_SKILL_COPY,
} from './content.es-ES';
import {
  PT_BR_DESIGN_SYSTEM_CATEGORIES,
  PT_BR_DESIGN_SYSTEM_SUMMARIES,
  PT_BR_PROMPT_TEMPLATE_CATEGORIES,
  PT_BR_PROMPT_TEMPLATE_COPY,
  PT_BR_PROMPT_TEMPLATE_TAGS,
  PT_BR_SKILL_COPY,
} from './content.pt-BR';
import {
  AR_DESIGN_SYSTEM_CATEGORIES,
  AR_DESIGN_SYSTEM_SUMMARIES,
  AR_PROMPT_TEMPLATE_CATEGORIES,
  AR_PROMPT_TEMPLATE_COPY,
  AR_PROMPT_TEMPLATE_TAGS,
  AR_SKILL_COPY,
} from './content.ar';
import {
  FA_DESIGN_SYSTEM_CATEGORIES,
  FA_DESIGN_SYSTEM_SUMMARIES,
  FA_PROMPT_TEMPLATE_CATEGORIES,
  FA_PROMPT_TEMPLATE_COPY,
  FA_PROMPT_TEMPLATE_TAGS,
  FA_SKILL_COPY,
} from './content.fa';
import {
  KO_DESIGN_SYSTEM_CATEGORIES,
  KO_DESIGN_SYSTEM_SUMMARIES,
  KO_PROMPT_TEMPLATE_CATEGORIES,
  KO_PROMPT_TEMPLATE_COPY,
  KO_PROMPT_TEMPLATE_TAGS,
  KO_SKILL_COPY,
} from './content.ko';
import {
  PL_DESIGN_SYSTEM_CATEGORIES,
  PL_DESIGN_SYSTEM_SUMMARIES,
  PL_PROMPT_TEMPLATE_CATEGORIES,
  PL_PROMPT_TEMPLATE_COPY,
  PL_PROMPT_TEMPLATE_TAGS,
  PL_SKILL_COPY,
} from './content.pl';
import {
  HU_DESIGN_SYSTEM_CATEGORIES,
  HU_DESIGN_SYSTEM_SUMMARIES,
  HU_PROMPT_TEMPLATE_CATEGORIES,
  HU_PROMPT_TEMPLATE_COPY,
  HU_PROMPT_TEMPLATE_TAGS,
  HU_SKILL_COPY,
} from './content.hu';
import {
  UK_DESIGN_SYSTEM_CATEGORIES,
  UK_DESIGN_SYSTEM_SUMMARIES,
  UK_PROMPT_TEMPLATE_CATEGORIES,
  UK_PROMPT_TEMPLATE_COPY,
  UK_PROMPT_TEMPLATE_TAGS,
  UK_SKILL_COPY,
} from './content.uk';
import {
  TR_DESIGN_SYSTEM_CATEGORIES,
  TR_DESIGN_SYSTEM_SUMMARIES,
  TR_PROMPT_TEMPLATE_CATEGORIES,
  TR_PROMPT_TEMPLATE_COPY,
  TR_PROMPT_TEMPLATE_TAGS,
  TR_SKILL_COPY,
} from './content.tr';
import {
  TH_DESIGN_SYSTEM_CATEGORIES,
  TH_DESIGN_SYSTEM_SUMMARIES,
  TH_PROMPT_TEMPLATE_CATEGORIES,
  TH_PROMPT_TEMPLATE_COPY,
  TH_PROMPT_TEMPLATE_TAGS,
  TH_SKILL_COPY,
} from './content.th';
import {
  IT_DESIGN_SYSTEM_CATEGORIES,
  IT_DESIGN_SYSTEM_SUMMARIES,
  IT_PROMPT_TEMPLATE_CATEGORIES,
  IT_PROMPT_TEMPLATE_COPY,
  IT_PROMPT_TEMPLATE_TAGS,
  IT_SKILL_COPY,
} from './content.it';

type LocalizedSkillCopy = { description?: string; examplePrompt?: string };
type LocalizedPromptTemplateCopy = Partial<Pick<PromptTemplateSummary, 'summary' | 'title'>>;
type LocalizedContentIds = {
  skills: string[];
  designSystems: string[];
  designSystemCategories: string[];
  promptTemplates: string[];
  promptTemplateCategories: string[];
  promptTemplateTags: string[];
};
type LocalizedContentBundle = {
  skillCopy: Record<string, LocalizedSkillCopy>;
  designSystemSummaries: Record<string, string>;
  designSystemCategories: Record<string, string>;
  promptTemplateCategories: Record<string, string>;
  promptTemplateTags: Record<string, string>;
  promptTemplateCopy: Record<string, LocalizedPromptTemplateCopy>;
};

const DE_SKILL_COPY: Record<string, LocalizedSkillCopy> = {
  'agent-browser': {
    examplePrompt:
      'Verifizieren Sie die lokale Open-Design-Vorschau mit agent-browser: starten oder verbinden Sie CDP Chrome, öffnen Sie http://127.0.0.1:17573/, melden Sie Titel, URL, sichtbare Texte und speichern Sie einen Screenshot.',
    description:
      'Browser-Automation für lokale Open-Design-Preview-Validierung. Verbindet sich mit einem geprüften CDP-Chrome-Endpunkt, liest gerenderten Seitenzustand, kann bei Bedarf klicken/tippen und speichert einen Screenshot.',
  },
  'blog-post': {
    examplePrompt:
      'Ein Long-form-Artikel / Blogpost — Masthead, Hero-Bild-Platzhalter, Artikeltext mit Abbildungen und Pull Quotes, Autorenzeile, verwandte Beiträge.',
  },
  'critique': {
    examplePrompt:
      'Führen Sie eine 5-dimensionale Kritik für das gerade erzeugte magazine-web-ppt Deck aus — bewerten Sie Philosophie / Hierarchie / Detail / Funktion / Innovation und geben Sie Keep / Fix / Quick-wins aus.',
  },
  'dashboard': {
    examplePrompt:
      'Admin- / Analytics-Dashboard in einer einzigen HTML-Datei.',
  },
  'dating-web': {
    examplePrompt:
      'Entwerfen Sie ‚mutuals‘ — eine Dating-Site für X-Poster. Tägliches Digest-Dashboard mit Statistiken, Balkendiagramm für gegenseitige Matches und Community-Ticker.',
  },
  'design-brief': {},
  'digital-eguide': {
    examplePrompt:
      'Entwerfen Sie ‚The Creator\'s Style & Format Guide‘ — Coverseite und eine Innenseite für eine Lifestyle-Creator-Brand.',
  },
  'docs-page': {
    examplePrompt:
      'Eine Dokumentationsseite — linke Navigation, scrollbarer Artikelbereich, rechte Inhaltsübersicht.',
  },
  'open-design-landing': {
    examplePrompt:
      'Entwerfen Sie die Open-Design-Marketing-Landingpage im Atelier-Zero- / Monocle-Stil — warme Papierleinwand, surreale Plaster-und-Architektur-Collage, übergroße gemischte Italic-Serif-Display-Type, römische Ziffern als Sektionsmarker und ein einziger Korallenakzent.',
  },
  'open-design-landing-deck': {
    examplePrompt:
      'Erstellen Sie das Open-Design-Pitch-Deck im Atelier-Zero-Stil — Cover mit Hero-Plate, römische Sektions-Trenner, Stats-Slide (31 Skills · 72 Systeme · 12 CLIs), Kundenzitat, CTA und Mega-Italic-Serif-End-Card. Horizontal-Swipe-Pagination wie eine Print-Magazine.',
    description:
      'Erstellt ein Single-File-Slide-Deck im Atelier-Zero-Stil (warmes Papier, italic-serif Akzent-Spans, korallenfarbene Schluss-Dots, surreale Collage-Platten). Horizontale Magazin-Pagination mit Pfeiltasten- und Leertaste-Navigation, Live-HUD mit Slide-Zähler und Fortschrittsbalken; teilt sich Stylesheet und 16-Slot-Bildbibliothek mit der Schwester-Skill `open-design-landing`.',
  },
  'email-marketing': {
    examplePrompt:
      'Entwerfen Sie eine Launch-E-Mail für eine sportliche Laufschuhmarke — Masthead, Hero, großes Headline-Lockup, Specs Grid, CTA.',
  },
  'eng-runbook': {
    examplePrompt:
      'Schreiben Sie ein Runbook für unseren Auth-Service — Alerts, Dashboards, Standardverfahren, On-Call-Rotation.',
  },
  'faq-page': {
    examplePrompt:
      'Eine FAQ-Seite mit zusammenklappbaren Akkordeon-Abschnitten, Suchfunktion und Kategoriefilterung.',
  },
  'finance-report': {
    examplePrompt:
      'Erstellen Sie einen Q3-Finanzbericht für ein Early-Stage-SaaS — MRR, Burn, Bruttomarge, Top-Accounts.',
  },
  'gamified-app': {
    examplePrompt:
      'Entwerfen Sie eine gamifizierte Life-Management-App — mobiler Multi-Screen-Prototyp: Cover-Poster, heutige Quests mit XP und Quest-Detail. ‚Daily quests for becoming a better human.‘',
  },
  'magazine-web-ppt': {
    examplePrompt:
      'Erstellen Sie mir ein Magazin-PPT über ‚Ein-Personen-Unternehmen · von AI gefaltete Organisationen‘, 25-minütiger Vortrag, Zielgruppe Designer + Gründer. Empfehlen Sie zuerst eine Richtung (Monocle / WIRED / Kinfolk / Domus / Lab), damit ich wählen kann.',
  },
  'hatch-pet': {
    examplePrompt:
      'Brüten Sie mir ein winziges Pixel-Pet aus — ein freundlicher Shiba in einem kuscheligen Pulli. Nutzen Sie die hatch-pet-Skill durchgehend.',
    description:
      'Erstellt, repariert, validiert und packt ein Codex-kompatibles animiertes Pet-Spritesheet (8x9 Atlas, 192x208 Zellen) inklusive QA-Kontaktbogen, Vorschauvideos und pet.json.',
  },
  'hr-onboarding': {
    examplePrompt:
      'Erstellen Sie einen 30-Tage-Onboardingplan für einen neuen Product Designer in einem 40-Personen-Startup.',
  },
  'html-ppt': {},
  'html-ppt-course-module': {},
  'html-ppt-graphify-dark-graph': {},
  'html-ppt-hermes-cyber-terminal': {},
  'html-ppt-knowledge-arch-blueprint': {},
  'html-ppt-obsidian-claude-gradient': {},
  'html-ppt-pitch-deck': {},
  'html-ppt-presenter-mode': {},
  'html-ppt-product-launch': {},
  'html-ppt-tech-sharing': {},
  'html-ppt-testing-safety-alert': {},
  'html-ppt-weekly-report': {},
  'html-ppt-xhs-pastel-card': {},
  'html-ppt-xhs-white-editorial': {},
  'image-poster': {
    examplePrompt:
      'Editorial-Poster für ein Indie-Filmfestival — eine kräftige abstrakte Silhouette auf warmem, leicht körnigem Papier; handgesetzter Sans-Serif-Titel oben, Festivaldaten und Ort unten in Monospace. Gedämpfte Ocker- und Tintenpalette.',
    description:
      'Einzelbild-Generierung für Poster, Key Art und Editorial-Illustrationen. Standard ist gpt-image-2, der Workflow ist aber provider-agnostisch.',
  },
  'invoice': {
    examplePrompt:
      'Erstellen Sie eine Rechnung eines freiberuflichen Designstudios an einen Kunden für ein Brand-Identity-Projekt — drei Positionen, 10% Retainer, 9% Umsatzsteuer.',
  },
  'kami-deck': {
    examplePrompt:
      'Erstellen Sie ein sechsteiliges Konferenz-Deck im kami-Stil (紙) — warmes Pergament, Tintenblau auf dem Cover, eine Serifenschnittstärke, horizontaler Magazin-Swipe.',
    description:
      'Erzeugt ein druckreifes Slide-Deck im kami-Designsystem: warmes Pergament (oder Tintenblau auf Cover/Kapitel), Serif nur in einer Schnittstärke, Tintenblau-Akzent ≤5% pro Folie, ohne Kursiv. Horizontale Magazin-Pagination (←/→ · Rad · Wischen · ESC-Übersicht). Eine eigenständige HTML-Datei, nur Google Fonts.',
  },
  'kami-landing': {
    examplePrompt:
      'Entwerfen Sie eine einseitige Studio-One-Pager im kami-Stil — Pergament-Leinwand, Tintenblau-Akzent, editorial wie ein Whitepaper.',
    description:
      'Erzeugt eine druckreife Einseiter im kami-Stil (紙): warmes Pergament, Tintenblau-Akzent, Serif in einer Schnittstärke, kein Kursiv, keine kühlen Grautöne. Liest sich wie Whitepaper oder Studio-One-Pager, nicht wie App-UI. Mehrsprachig (EN · zh-CN · ja). Eine eigenständige HTML-Datei ohne Abhängigkeiten.',
  },
  'kanban-board': {
    examplePrompt:
      'Erstellen Sie ein Kanban-Board für ein 5-köpfiges Growth-Team mitten im Sprint — Backlog, Doing, Review, Done.',
  },
  'live-artifact': {
    examplePrompt:
      'Erstellen Sie ein interaktives Live-Artefakt mit Statuskarten, Datentabelle und einem Detailpanel, das auf Auswahländerungen reagiert.',
  },
  'magazine-poster': {
    examplePrompt:
      'Entwerfen Sie ein Editorial-Poster im Magazin-Stil — ‚You don\'t need a designer to ship your first draft anymore.‘ Zeitungspapier, sechs nummerierte Abschnitte.',
  },
  'meeting-notes': {
    examplePrompt:
      'Schreiben Sie Notizen aus einem 60-minütigen Weekly des Growth-Teams — Agenda, Entscheidungen, Action Items mit Verantwortlichen, nächstes Meeting.',
  },
  'mobile-app': {
    examplePrompt:
      'Ein Mobile-App-Screen, gerendert in einem pixelgenauen iPhone-15-Pro-Rahmen auf der Seite.',
  },
  'mobile-onboarding': {
    examplePrompt:
      'Entwerfen Sie einen 3-Screen-Mobile-Onboarding-Flow für eine Meditations-App — Welcome, Value Props, Sign-in.',
  },
  'pm-spec': {
    examplePrompt:
      'Schreiben Sie mir eine PRD für Two-Factor Auth in unserer SaaS-App — Problem, Scope, Meilensteine, offene Fragen.',
  },
  'pptx-html-fidelity-audit': {
    examplePrompt:
      'Vergleichen Sie deck.pptx mit deck.html, listen Sie Layout-Drift auf (Fußzeilen-Überlauf, fehlendes Italic, Hero nicht zentriert) und exportieren Sie mit Footer-Rail + Cursor-Flow neu.',
  },
  'pricing-page': {
    examplePrompt:
      'Eine eigenständige Pricing Page — Header, Plan-Stufen, Feature-Vergleichstabelle und FAQ.',
  },
  'replit-deck': {
    examplePrompt:
      'Single-file horizontal-swipe HTML deck im Stil der Landing-Page-Template-Galerie von Replit Slides.',
  },
  'saas-landing': {
    examplePrompt:
      'Einseitige SaaS-Landingpage mit Hero, Features, Social Proof, Pricing und CTA.',
  },
  'simple-deck': {
    examplePrompt:
      'Single-file horizontal-swipe HTML deck.',
  },
  'social-carousel': {
    examplePrompt:
      'Entwerfen Sie ein 3-Karten-Cinematic-Social-Carousel — ‚onwards.‘, ‚to the next one.‘, ‚looking ahead.‘. 1080×1080 Squares, direkt bereit für Instagram.',
  },
  'sprite-animation': {
    examplePrompt:
      'Erstellen Sie eine sprite-basierte Animation mit Trivia zur Geschichte von Nintendo. Kombinieren Sie Pixel-Maskottchen, animierten Text und einen Hanafuda-Akzent. Farbe und Typografie sollen sich wie die Nintendo-Brand anfühlen.',
  },
  'team-okrs': {
    examplePrompt:
      'Erstellen Sie einen OKR-Tracker für Q4 — drei Objectives, je drei Key Results, Progress Bars, Verantwortliche, Status-Pills.',
  },
  'tweaks': {
    examplePrompt:
      'Ergänzen Sie diese Landingpage um ein Tweak Panel — Accent Color, Type Scale, Density, Light/Dark — und persistieren Sie in localStorage, damit die Auswahl nach Refresh erhalten bleibt.',
  },
  'web-prototype': {
    examplePrompt:
      'Allzweck-Prototyp für Desktop-Web.',
  },
  'weekly-update': {
    examplePrompt:
      'Erstellen Sie ein Weekly-Update-Deck für das Growth-Team — was fertig wurde, was läuft, Blocker, Kennzahlen und Fragen für nächste Woche.',
  },
  'wireframe-sketch': {
    examplePrompt:
      'Skizzieren Sie ein handgezeichnetes Wireframe v0.1 für ein Portal — vier Varianten als Tabs auf Millimeterpapier, Marker-Headlines, Sticky-Note-Anmerkungen, schraffierte Chart-Platzhalter.',
  },
};

const DE_DESIGN_SYSTEM_SUMMARIES: Record<string, string> = {
  airbnb: 'Reisemarktplatz. Warmer Korallenakzent, fotogetrieben, abgerundete UI.',
  airtable: 'Spreadsheet-Datenbank-Hybrid. Farbenfroh, freundlich, strukturierte Datenästhetik.',
  apple: 'Unterhaltungselektronik. Premium-Weißraum, SF Pro, filmische Bildsprache.',
  'atelier-zero':
    'Editoriales Studio-System. Warme Papierleinwand, surreale Plaster-und-Architektur-Collage, gemischte Italic-Serif-Display-Type, römische Ziffern als Sektionsmarker und ein einziger Korallenakzent — gemacht für Magazin-Landingpages, Studio-Sites und Manifestseiten.',
  binance: 'Krypto-Börse. Kräftiger gelber Akzent auf Monochrom, Trading-Floor-Dringlichkeit.',
  bmw: 'Luxusautomobil. Dunkle Premium-Flächen, präzise deutsche Engineering-Ästhetik.',
  bugatti: 'Hypercar-Marke. Kinodunkle Leinwand, monochrome Strenge, monumentale Display-Type.',
  cal: 'Open-Source-Terminplanung. Saubere neutrale UI, entwicklerorientierte Einfachheit.',
  claude: 'Anthropics AI-Assistent. Warmer Terrakotta-Akzent, klares Editorial-Layout.',
  clay: 'Kreativagentur. Organische Formen, weiche Verläufe, art-directed Layout.',
  clickhouse: 'Schnelle Analytics-Datenbank. Gelb akzentuierter, technischer Dokumentationsstil.',
  'cloudflare-kumo':
    'Cloudflares Komponentensystem für moderne Web-Apps: semantische Hell-/Dunkel-Tokens, kompakte Inter-Typografie, geschichtete neutrale Flächen, barrierearme Controls und charttaugliche Farbregeln.',
  cohere: 'Enterprise-AI-Plattform. Lebendige Verläufe, datenreiche Dashboard-Ästhetik.',
  coinbase: 'Krypto-Börse. Klare blaue Identität, vertrauensfokussiert, institutionelles Gefühl.',
  composio: 'Tool-Integrationsplattform. Modern dunkel mit farbigen Integrationsicons.',
  cursor: 'AI-first Code-Editor. Schlanke dunkle Oberfläche, Verlaufsakzente.',
  default:
    'Sauberer, produktorientierter Standard. Nutzen, wenn der Brief keine bestimmte Stimmung verlangt — gut für B2B-Tools, Dashboards und Utility-Pages.',
  elevenlabs: 'AI-Voice-Plattform. Dunkle filmische UI, Audio-Waveform-Ästhetik.',
  expo: 'React-Native-Plattform. Dunkles Theme, enge Laufweite, codezentriert.',
  ferrari: 'Luxusautomobil. Chiaroscuro-Editorial, Ferrari-Red-Akzente, filmisches Schwarz.',
  figma: 'Kollaboratives Design-Tool. Lebendige Mehrfarbigkeit, spielerisch und professionell.',
  framer: 'Website-Builder. Mutiges Schwarz und Blau, motion-first, designorientiert.',
  hashicorp: 'Infrastrukturautomatisierung. Sauberer Enterprise-Look, Schwarz und Weiß.',
  ibm: 'Enterprise-Technologie. Carbon Design System, strukturierte blaue Palette.',
  intercom: 'Customer Messaging. Freundliche blaue Palette, konversationelle UI-Muster.',
  kami:
    'Editoriales Papiersystem. Warme Pergament-Leinwand, tintenblauer Akzent, Serif in nur einem Schnitt — gemacht für Lebensläufe, One-Pager, White-Paper, Portfolios und Slide-Decks.',
  kraken: 'Krypto-Trading. Dunkle UI mit violettem Akzent, datenreiche Dashboards.',
  lamborghini: 'Supercar-Marke. Echtschwarze Flächen, Goldakzente, dramatische Großbuchstaben-Typografie.',
  'linear-app': 'Projektmanagement. Ultraminimal, präzise, violetter Akzent.',
  lovable: 'AI-Full-Stack-Builder. Spielerische Verläufe, freundliche Dev-Ästhetik.',
  mastercard: 'Globales Zahlungsnetzwerk. Warme Cream-Leinwand, orbitale Pillenformen, Editorial-Wärme.',
  meta: 'Tech-Retail-Store. Fotografiezentriert, binäre Hell/Dunkel-Flächen, Meta-Blue CTAs.',
  minimax: 'AI-Modellanbieter. Mutige dunkle Oberfläche mit Neonakzenten.',
  mintlify: 'Dokumentationsplattform. Sauber, grün akzentuiert, fürs Lesen optimiert.',
  miro: 'Visuelle Zusammenarbeit. Heller gelber Akzent, Infinite-Canvas-Ästhetik.',
  'mistral-ai': 'Open-Weight-LLM-Anbieter. Französisch konstruiertes Minimalismusgefühl, violett getönt.',
  mongodb: 'Dokumentendatenbank. Grünes Leaf-Branding, Fokus auf Entwicklerdokumentation.',
  nike: 'Sporthandel. Monochrome UI, massive Großbuchstaben, Full-Bleed-Fotografie.',
  notion: 'All-in-one-Workspace. Warmer Minimalismus, Serif-Headings, weiche Flächen.',
  nvidia: 'GPU-Computing. Grün-schwarze Energie, technische Power-Ästhetik.',
  ollama: 'LLMs lokal ausführen. Terminal-first, monochrome Einfachheit.',
  'opencode-ai': 'AI-Coding-Plattform. Entwicklerzentriertes dunkles Theme.',
  pinterest: 'Visuelle Entdeckung. Roter Akzent, Masonry Grid, bildfokussiert.',
  playstation:
    'Gaming-Konsolen-Retail. Drei-Flächen-Channel-Layout, ruhige Autorität in Display-Type, cyanfarbene Hover-Skalierung.',
  posthog: 'Product Analytics. Spielerisches Branding, entwicklerfreundliche dunkle UI.',
  raycast: 'Produktivitätslauncher. Schlankes dunkles Chrome, lebendige Verlaufsakzente.',
  renault: 'Französisches Automobil. Lebendige Aurora-Verläufe, NouvelR-Typografie, starke Energie.',
  replicate: 'ML-Modelle per API ausführen. Saubere weiße Leinwand, code-orientiert.',
  resend: 'E-Mail-API. Minimalistisches dunkles Theme, Monospace-Akzente.',
  revolut: 'Digital Banking. Schlanke dunkle Oberfläche, Verlaufskarten, Fintech-Präzision.',
  runwayml: 'AI-Videogenerierung. Filmische dunkle UI, medienreiches Layout.',
  sanity: 'Headless CMS. Roter Akzent, content-first Editorial-Layout.',
  sentry: 'Fehler-Monitoring. Dunkles Dashboard, datenreich, pink-violetter Akzent.',
  shopify: 'E-Commerce-Plattform. Dark-first und filmisch, neongrüner Akzent, ultraleichte Type.',
  spacex: 'Raumfahrttechnologie. Strenges Schwarz-Weiß, Full-Bleed-Bildsprache, futuristisch.',
  spotify: 'Musikstreaming. Lebendiges Grün auf Dunkel, fette Type, album-art-driven.',
  starbucks:
    'Globale Kaffee-Retail-Marke. Vierstufiges grünes System, warme Cream-Leinwand, Full-Pill-Buttons.',
  stripe: 'Payment-Infrastruktur. Signatur-violette Verläufe, Weight-300-Eleganz.',
  supabase: 'Open-Source-Firebase-Alternative. Dunkles Smaragd-Theme, code-first.',
  superhuman: 'Schneller E-Mail-Client. Premium-dunkle UI, keyboard-first, violetter Glow.',
  tesla: 'Elektrisches Automobil. Radikale Reduktion, Full-Viewport-Fotografie, nahezu keine UI.',
  theverge:
    'Tech-Editorial-Medium. Acid-Mint- und Ultraviolett-Akzente, Manuka-Display, Rave-Flyer-Story-Tiles.',
  'together-ai': 'Open-Source-AI-Infrastruktur. Technisch, blueprint-artiges Design.',
  uber: 'Mobilitätsplattform. Kräftiges Schwarz-Weiß, enge Type, urbane Energie.',
  vercel: 'Frontend-Deployment. Schwarz-Weiß-Präzision, Geist Font.',
  vodafone: 'Globale Telekommarke. Monumentale Großbuchstaben-Display-Type, Vodafone-Red-Kapitelbänder.',
  voltagent: 'AI-Agent-Framework. Void-schwarze Leinwand, Smaragdakzent, terminal-nativ.',
  'warm-editorial':
    'Serifengeführte Magazin-Ästhetik. Terrakotta-Akzent auf warmem Off-White-Papier — gut für Long-form, Editorial und brandgeführte Marketingseiten.',
  warp: 'Modernes Terminal. Dunkle IDE-artige Oberfläche, blockbasierte Command-UI.',
  webflow: 'Visueller Web-Builder. Blau akzentuiert, polierte Marketing-Site-Ästhetik.',
  wired: 'Tech-Magazin. Papierweiße Broadsheet-Dichte, Custom-Serif-Display, Mono-Kicker, tintenblaue Links.',
  wise: 'Geldtransfer. Leuchtend grüner Akzent, freundlich und klar.',
  'x-ai': 'Elon Musks AI-Lab. Strenger Monochrom-Look, futuristischer Minimalismus.',
  xiaohongshu: 'Lifestyle-UGC-Social-Plattform. Singuläres Brand-Rot, großzügiger Radius, content-first.',
  wechat: 'WeChat Mini Programs. Frisches Grün (#07C160), PingFang SC, Chat-Bubble-UI, Tab-Leiste.',
  zapier: 'Automatisierungsplattform. Warmes Orange, freundlich illustrationsgetrieben.',
};

const DE_DESIGN_SYSTEM_CATEGORIES: Record<string, string> = {
  Starter: 'Starter',
  'AI & LLM': 'AI & LLM',
  'Bold & Expressive': 'Mutig & Ausdrucksstark',
  'Creative & Artistic': 'Kreativ & Künstlerisch',
  'Developer Tools': 'Entwickler-Tools',
  'Layout & Structure': 'Layout & Struktur',
  'Modern & Minimal': 'Modern & Minimal',
  'Morphism & Effects': 'Morphism & Effekte',
  'Productivity & SaaS': 'Produktivität & SaaS',
  'Professional & Corporate': 'Professionell & Corporate',
  'Backend & Data': 'Backend & Daten',
  'Design & Creative': 'Design & Kreativität',
  'Fintech & Crypto': 'Fintech & Krypto',
  'E-Commerce & Retail': 'E-Commerce & Handel',
  'Media & Consumer': 'Medien & Consumer',
  'Social & Messaging': 'Social & Messaging',
  Automotive: 'Automotive',
  'Editorial & Print': 'Editorial & Print',
  'Editorial · Studio': 'Editorial · Studio',
  'Retro & Nostalgic': 'Retro & Nostalgisch',
  'Themed & Unique': 'Thematisch & Einzigartig',
  'Editorial / Personal / Publication': 'Editorial / Persönlich / Publikation',
  Uncategorized: 'Nicht kategorisiert',
};

const DE_PROMPT_TEMPLATE_CATEGORIES: Record<string, string> = {
  Infographic: 'Infografik',
  'Anime / Manga': 'Anime / Manga',
  'App / Web Design': 'App- / Webdesign',
  'Game UI': 'Spiel-UI',
  Illustration: 'Illustration',
  'Profile / Avatar': 'Profil / Avatar',
  'Social Media Post': 'Social-Media-Post',
  General: 'Allgemein',
  Advertising: 'Werbung',
  'Motion Graphics': 'Motion Graphics',
  Cinematic: 'Filmisch',
  'VFX / Fantasy': 'VFX / Fantasy',
  Anime: 'Anime',
  'Social / Meme': 'Social / Meme',
  Branding: 'Branding',
  Data: 'Daten',
  Marketing: 'Marketing',
  Product: 'Produkt',
  'Short Form': 'Short Form',
  Travel: 'Reise',
  'Live Artifact': 'Live-Artefakt',
  'VFX / HTML-in-Canvas': 'VFX / HTML-in-Canvas',
};

const DE_PROMPT_TEMPLATE_TAGS: Record<string, string> = {
  '3d': '3D',
  '3d-render': '3D-Render',
  action: 'Action',
  'ancient-china': 'Altes China',
  anime: 'Anime',
  'app-showcase': 'App-Showcase',
  archery: 'Archery',
  arpg: 'ARPG',
  'audio-reactive': 'Audio-reaktiv',
  'boss-fight': 'Boss Fight',
  brand: 'Brand',
  branding: 'Branding',
  captions: 'Untertitel',
  cavalry: 'Cavalry',
  chart: 'Chart',
  childlike: 'Kindlich',
  choreography: 'Choreografie',
  cinematic: 'Filmisch',
  'cinematic-romance': 'Filmische Romanze',
  combat: 'Kampf',
  combo: 'Combo',
  'companion-to-image': 'Companion to Image',
  counter: 'Counter',
  crayon: 'Wachsmalstift',
  cyberpunk: 'Cyberpunk',
  dance: 'Tanz',
  'data-viz': 'Data-Viz',
  editorial: 'Editorial',
  'elden-ring': 'Elden Ring',
  endcard: 'End Card',
  escort: 'Escort',
  'escort-mission': 'Escort Mission',
  fantasy: 'Fantasy',
  fashion: 'Mode',
  'fighting-game': 'Fighting Game',
  food: 'Food',
  'game-cinematic': 'Game Cinematic',
  'game-ui': 'Spiel-UI',
  'grid-sheet': 'Grid Sheet',
  guanyu: 'Guanyu',
  'hand-drawn': 'Handgezeichnet',
  hud: 'HUD',
  'hud-safe': 'HUD-safe',
  hype: 'Hype',
  idol: 'Idol',
  illustration: 'Illustration',
  'image-to-image': 'Bild-zu-Bild',
  infographic: 'Infografik',
  japanese: 'Japanisch',
  karaoke: 'Karaoke',
  'key-visual': 'Key Visual',
  'kinetic-typography': 'Kinetische Typografie',
  'linear-style': 'Linear-Stil',
  'live-artifact': 'Live-Artefakt',
  logo: 'Logo',
  lyubu: 'Lyu Bu',
  map: 'Karte',
  marketing: 'Marketing',
  minimal: 'Minimal',
  mmo: 'MMO',
  mobile: 'Mobile',
  money: 'Geld',
  'mounted-combat': 'Mounted Combat',
  nature: 'Natur',
  'open-world': 'Open World',
  'otaku-dance': 'Otaku Dance',
  outro: 'Outro',
  overlay: 'Overlay',
  pipeline: 'Pipeline',
  'pose-reference': 'Pose Reference',
  portrait: 'Porträt',
  product: 'Produkt',
  'product-promo': 'Produkt-Promo',
  rework: 'Überarbeiten',
  route: 'Route',
  saas: 'SaaS',
  sequence: 'Sequenz',
  sizzle: 'Sizzle',
  social: 'Social',
  storyboard: 'Storyboard',
  'street-fighter': 'Street Fighter',
  'style-transfer': 'Stiltransfer',
  tekken: 'Tekken',
  'three-kingdoms': 'Three Kingdoms',
  tiktok: 'TikTok',
  'title-card': 'Title Card',
  transform: 'Transformieren',
  travel: 'Reise',
  tts: 'TTS',
  typography: 'Typografie',
  'unreal-engine-5': 'Unreal Engine 5',
  vertical: 'Vertikal',
  'video-reference': 'Video Reference',
  'vs-screen': 'VS Screen',
  'website-to-video': 'Website-zu-Video',
  wuxia: 'Wuxia',
  zhaoyun: 'Zhaoyun',
  dashboard: 'Dashboard',
  data: 'Daten',
  destruction: 'Zerstörung',
  displacement: 'Displacement',
  hero: 'Hero',
  'html-in-canvas': 'HTML-in-Canvas',
  iphone: 'iPhone',
  keynote: 'Keynote',
  liquid: 'Liquid',
  'liquid-glass': 'Liquid Glass',
  macbook: 'MacBook',
  magnetic: 'Magnetic',
  particles: 'Partikel',
  portal: 'Portal',
  'product-demo': 'Produkt-Demo',
  shader: 'Shader',
  shatter: 'Shatter',
  text: 'Text',
  webgl: 'WebGL',
};

const DE_PROMPT_TEMPLATE_COPY: Record<string, LocalizedPromptTemplateCopy> = {
  '3d-stone-staircase-evolution-infographic': {
    title: '3D-Infografik einer Steintreppen-Evolution',
    summary:
      'Verwandelt eine flache Evolutions-Zeitachse in eine realistische 3D-Steintreppen-Infografik mit detaillierten Organismus-Renderings und strukturierten Seitenpanels.',
  },
  'anime-martial-arts-battle-illustration': {
    title: 'Anime-Kampfsport-Battle-Illustration',
    summary:
      'Erzeugt eine dynamische, wirkungsvolle Anime-Illustration von zwei weiblichen Figuren, die in einem traditionellen Dojo mit elementaren Energieeffekten kämpfen.',
  },
  'e-commerce-live-stream-ui-mockup': {
    title: 'E-Commerce-Livestream-UI-Mockup',
    summary:
      'Erzeugt ein realistisches Social-Media-Livestream-Interface über einem Porträt, inklusive anpassbarer Chat-Nachrichten, Geschenk-Popups und Produktkaufkarte.',
  },
  'illustrated-city-food-map': {
    title: 'Illustrierte Stadt-Food-Map',
    summary:
      'Erzeugt eine handgezeichnete Tourist Map im Aquarellstil mit nummerierten lokalen Spezialitäten, Sehenswürdigkeiten und Legende.',
  },
  'infographic-otaku-dance-choreography-breakdown-gokurakujodo-16-panels': {},
  'momotaro-explainer-slide-in-hybrid-style': {
    title: 'Momotaro-Erklärslide im Hybrid-Stil',
    summary:
      'Kombiniert die einfache, warme Ästhetik von Irasutoya-Illustrationen mit der hohen Informationsdichte japanischer Behörden-Slides.',
  },
  'profile-avatar-anime-girl-to-cinematic-photo': {
    title: 'Profil / Avatar - Anime-Girl zu filmischem Foto',
    summary:
      'Verwandelt eine Charakterreferenz-Illustration in ein realistisches, warm getöntes Vintage-Interieur-Porträt und bewahrt Outfit, Pose und Katze.',
  },
  'profile-avatar-casual-fashion-grid-photoshoot': {
    title: 'Profil / Avatar - Casual-Fashion-Grid-Fotoshooting',
    summary:
      'Strukturierter JSON-Prompt für eine 4-Foto-Collage eines lässigen Fashion-Shootings mit detaillierten Parametern für Person und Licht.',
  },
  'profile-avatar-cinematic-south-asian-male-portrait-with-vultures': {
    title: 'Profil / Avatar - Filmisches südasiatisches Männerporträt mit Geiern',
    summary:
      'Detailliertes filmisches Porträt eines jungen südasiatischen Mannes in einer düsteren Dark-Fantasy-Szene, umgeben von Geiern und Raben.',
  },
  'profile-avatar-cyberpunk-anime-portrait-with-neon-face-text': {
    title: 'Profil / Avatar - Cyberpunk-Anime-Porträt mit Neon-Gesichtstext',
    summary:
      'Stilvolles neongetränktes Anime-Porträt für Poster, Social-Media-Art oder futuristische Branding-Visuals.',
  },
  'profile-avatar-elegant-fantasy-girl-in-violet-garden': {
    title: 'Profil / Avatar - Elegantes Fantasy-Girl im violetten Garten',
    summary:
      'Erzeugt ein poliertes Anime-Fantasy-Porträt einer eleganten Frau mit glänzend gestyltem Haar, violett-schwarzer Kleidung und magischem Blumengarten.',
  },
  'profile-avatar-ethereal-blue-haired-fantasy-portrait': {
    title: 'Profil / Avatar - Ätherisches blauhaariges Fantasy-Porträt',
    summary:
      'Erzeugt ein weiches, leuchtendes Anime-Fantasy-Porträt für elegante vertikale Key Art oder Charakterillustrationen mit fließendem Haar.',
  },
  'profile-avatar-glamorous-woman-in-black-portrait': {
    title: 'Profil / Avatar - Glamouröses Frauenporträt in Schwarz',
    summary:
      'Erzeugt ein fotorealistisches Luxusporträt einer eleganten Frau in schwarzem Outfit, ideal für Fashion Editorials oder Beauty Imagery.',
  },
  'profile-avatar-hyper-realistic-selfie-texture-prompts': {
    title: 'Profil / Avatar - Hyperrealistische Selfie-Textur-Prompts',
    summary:
      'Detaillierte Prompt-Snippets für realistische Hauttexturen und authentisches Smartphone-Selfie-Framing mit sichtbaren Poren und natürlichem Licht.',
  },
  'profile-avatar-lavender-fantasy-mage-portrait': {
    title: 'Profil / Avatar - Lavendel-Fantasy-Magierinnenporträt',
    summary:
      'Erzeugt ein poliertes Anime-Fantasy-Porträt einer eleganten Magierprinzessin mit blondem Haar, violetten Blumen und Kristallkleidung.',
  },
  'profile-avatar-monochrome-studio-portrait': {
    title: 'Profil / Avatar - Monochromes Studio-Porträt',
    summary:
      'High-end Commercial-Photography-Prompt für ein monochromes Porträt mit markant geteiltem Hintergrund und dramatischem Studiolicht.',
  },
  'profile-avatar-old-photo-restoration-to-dslr-portrait': {
    title: 'Profil / Avatar - Alte Fotorestaurierung zu DSLR-Porträt',
    summary:
      'Restauriert ein beschädigtes Vintage-Familienfoto mit vier Personen zu einem sauberen, kolorierten, hochauflösenden realistischen Porträt.',
  },
  'profile-avatar-poetic-woman-in-garden-portrait': {
    title: 'Profil / Avatar - Poetisches Frauenporträt im Garten',
    summary:
      'Erzeugt ein realistisches Editorial-Porträt einer belesenen jungen Frau in einem sonnigen Garten, ideal für Lifestyle-Fotografie oder Literary Branding.',
  },
  'profile-avatar-professional-identity-portrait-wallpaper': {
    title: 'Profil / Avatar - Professionelles Identity-Porträt-Wallpaper',
    summary:
      'Erzeugt ein hochauflösendes Premium-Wallpaper mit einer Person in professioneller Kleidung, beruflichen Aktivitäten und Typografie.',
  },
  'profile-avatar-realistically-imperfect-ai-selfie': {
    title: 'Profil / Avatar - Realistisch unperfektes AI-Selfie',
    summary:
      'Kreativer GPT-Image-2-Prompt für ein „misslungenes“ Selfie, das wie ein zufälliger, niedrigqualitativer Smartphone-Schnappschuss wirkt.',
  },
  'profile-avatar-signed-marker-portrait-on-shikishi': {
    title: 'Profil / Avatar - Signiertes Marker-Porträt auf Shikishi',
    summary:
      'Erzeugt ein lebendiges signiertes Marker-Porträt auf quadratischem Shikishi-Board für Fan-Art-Autogramme und persönliche Dankesvisuals.',
  },
  'profile-avatar-snow-rabbit-empress-portrait': {
    title: 'Profil / Avatar - Schneehasen-Kaiserin-Porträt',
    summary:
      'Realistischer Fantasy-Porträtprompt für eine königliche, hasenmotivierte Frau in winterlichem Hanfu vor einem verschneiten Bergtempel.',
  },
  'profile-avatar-snow-rabbit-mask-hanfu-portrait': {
    title: 'Profil / Avatar - Schneehasenmasken-Hanfu-Porträt',
    summary:
      'Erzeugt ein filmisches Winter-Fantasy-Porträt einer maskierten Frau in weißem Hanfu mit Hasenmotiv, ideal für elegante Charakterkunst.',
  },
  'profile-avatar-snowy-rabbit-hanfu-portrait': {
    title: 'Profil / Avatar - Verschneites Hasen-Hanfu-Porträt',
    summary:
      'Erzeugt ein ultradetailliertes Fantasy-Beauty-Porträt einer hasenohrigen Frau in besticktem Hanfu für Charakterkunst oder Kostümdesign.',
  },
  'profile-avatar-snowy-rabbit-spirit-portrait': {
    title: 'Profil / Avatar - Verschneites Hasengeist-Porträt',
    summary:
      'Erzeugt ein ruhiges Fantasy-Porträt einer anonymen hasenohrigen Frau im Winter, ideal für atmosphärische Charakterkunst.',
  },
  'profile-avatar-song-dynasty-hanfu-portrait': {
    title: 'Profil / Avatar - Hanfu-Porträt der Song-Dynastie',
    summary:
      'Optimierter Prompt für ein detailliertes realistisches Porträt einer Schönheit im traditionellen Hanfu der Song-Dynastie in einem antiken Hof.',
  },
  'social-media-post-anime-pokemon-shop-outfit-teaser-poster': {
    title: 'Social-Media-Post - Anime-Pokémon-Shop-Outfit-Teaser',
    summary:
      'Erzeugt ein weiches pastelliges Anime-Fashion-Announcement-Poster mit verschwommenem Gesicht in einem Pokémon-Store.',
  },
  'social-media-post-cinematic-elevator-scene': {
    title: 'Social-Media-Post - Filmische Aufzugsszene',
    summary:
      'Prompt für eine düstere, filmische Szene einer Frau in einem metallischen Aufzug mit realistischem Licht und Reflexionen.',
  },
  'social-media-post-confused-elf-girl-at-pastel-desk': {
    title: 'Social-Media-Post - Verwirrtes Elf-Girl am Pastell-Schreibtisch',
    summary:
      'Erzeugt eine weiche pastellige Anime-Illustration eines Elf-Girls am Computer in einem gemütlichen Kawaii-Workspace.',
  },
  'social-media-post-editorial-fashion-photography': {
    title: 'Social-Media-Post - Editorial-Fashion-Fotografie',
    summary:
      'Stimmungsvoller, fashion-fokussierter Prompt für eine minimalistische Studioszene mit weichem Licht und warmen Tönen.',
  },
  'social-media-post-fashion-editorial-collage': {
    title: 'Social-Media-Post - Fashion-Editorial-Collage',
    summary:
      'Hochdetaillierter 2x2-Fotocollage-Prompt für Fashion-Editorial-Shots mit konsistentem Styling, spezifischem Licht und Referenzgesicht.',
  },
  'social-media-post-psg-transfer-announcement-poster': {
    title: 'Social-Media-Post - PSG-Transfer-Ankündigungsposter',
    summary:
      'Kräftiges professionelles Football-Signing-Poster zur Ankündigung eines Spielerwechsels zu Paris Saint-Germain.',
  },
  'social-media-post-showa-day-retro-culture-magazine-cover': {
    title: 'Social-Media-Post - Retro-Kultur-Magazincover zum Showa Day',
    summary:
      'Warme Editorial-Seite zu einem japanischen Feiertag mit Anime-Charakterkunst, nostalgischer Showa-Straßenszene und Magazinlayout.',
  },
  'social-media-post-social-media-fashion-outfit-generation': {
    title: 'Social-Media-Post - Fashion-Outfit-Generierung',
    summary:
      'Prompt zur Generierung einer Woche Fashion-Blogger-Outfit-Empfehlungen auf Basis eines Charakterprofils, inklusive Labels und Preisen.',
  },
  'social-media-post-travel-snapshot-collage-prompt': {
    title: 'Social-Media-Post - Travel-Snapshot-Collage',
    summary:
      'Detaillierter Prompt für eine nostalgische 12-Frame-Collage aus smartphoneartigen Reisefotos einer Solo-Reise.',
  },
  'social-media-post-vintage-sign-painter-sketch': {
    title: 'Social-Media-Post - Vintage-Sign-Painter-Skizze',
    summary:
      'Erzeugt eine handgezeichnete Marker-Skizze auf Papier mit realistischen Details wie Graphitlinien und Tintenverlauf.',
  },
  'vr-headset-exploded-view-poster': {
    title: 'VR-Headset-Explosionsansicht-Poster',
    summary:
      'Erzeugt ein Hightech-Explosionsdiagramm eines VR-Headsets mit detaillierten Komponenten-Callouts und Promotion-Text.',
  },
  'game-screenshot-anime-fighting-game-captain-ryuuga-vs-kaze-renshin': {},
  'game-screenshot-three-kingdoms-guanyu-slaying-yanliang': {},
  'game-screenshot-three-kingdoms-lyubu-yuanmen-archery': {},
  'game-screenshot-three-kingdoms-zhaoyun-cradle-escape': {},
  'game-ui-ancient-china-open-world-mmo-hud': {
    title: 'Spiel-UI - Altes China, Open-World-MMO-HUD',
    summary:
      'Erzeugt ein In-Game-HUD-Screenshot-Mockup für ein AAA-Open-World-MMO im alten China im filmischen photorealistischen Stil von Black Myth: Wukong, zentriert auf eine Schwertkämpferin in einer nebligen Bergszene mit vollständigem MMO-HUD (Charakterpanel, Minimap, Skill-Hotbar, Quest-Tracker, Chat).',
  },
  'illustration-crayon-kid-drawing-rework': {
    title: 'Illustration - Wachsmalstift-Kinderzeichnung-Überarbeitung',
    summary:
      'Ein Stiltransfer-Prompt, der jedes Referenzbild in eine handgezeichnete Wachsmalstift-Illustration verwandelt, die wirkt, als hätte sie ein 10-jähriges Kind gemalt. Ersetzt die Originalfarbpalette durch helle, verspielte Wachsmalstifttöne auf sauberem weißem Papier, mit kindlicher Deko wie Schlössern, Süßigkeiten, Sternen und Regenbögen. Funktioniert als Bild-zu-Bild-Edit in GPT-image-2.',
  },
  'social-media-post-sensational-girl-dance-storyboard-8-shots': {
    title: 'Social-Media-Post - Tanz-Storyboard eines Stylish Girls (8 Shots)',
    summary:
      'Ein vollständiges 8-Shot-Storyboard-Prompt-Set für die Erzeugung einer kohärenten Bild-für-Bild-Tanzsequenz einer stylischen Figur. Enthält gemeinsame globale Style-Token, einen wiederverwendbaren Negativ-Prompt und acht Einzelshots (Eröffnungspose → Hüftgroove → Body Wave → Beat-Drop-Hüftdreher → seitliche Hüftschwingung → Haarwurf → Power-Stance → Abschlusspose).',
  },
};

const LOCALIZED_CONTENT: Partial<Record<Locale, LocalizedContentBundle>> = {
  de: {
    skillCopy: DE_SKILL_COPY,
    designSystemSummaries: DE_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: DE_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: DE_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: DE_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: DE_PROMPT_TEMPLATE_COPY,
  },
  ru: {
    skillCopy: RU_SKILL_COPY,
    designSystemSummaries: RU_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: RU_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: RU_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: RU_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: RU_PROMPT_TEMPLATE_COPY,
  },
  fr: {
    skillCopy: FR_SKILL_COPY,
    designSystemSummaries: FR_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: FR_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: FR_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: FR_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: FR_PROMPT_TEMPLATE_COPY,
  },
  'zh-CN': {
    skillCopy: ZH_CN_SKILL_COPY,
    designSystemSummaries: ZH_CN_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: ZH_CN_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: ZH_CN_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: ZH_CN_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: ZH_CN_PROMPT_TEMPLATE_COPY,
  },
  ja: {
    skillCopy: JA_SKILL_COPY,
    designSystemSummaries: JA_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: JA_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: JA_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: JA_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: JA_PROMPT_TEMPLATE_COPY,
  },
  id: {
    skillCopy: ID_SKILL_COPY,
    designSystemSummaries: ID_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: ID_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: ID_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: ID_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: ID_PROMPT_TEMPLATE_COPY,
  },
  'es-ES': {
    skillCopy: ES_ES_SKILL_COPY,
    designSystemSummaries: ES_ES_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: ES_ES_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: ES_ES_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: ES_ES_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: ES_ES_PROMPT_TEMPLATE_COPY,
  },
  'pt-BR': {
    skillCopy: PT_BR_SKILL_COPY,
    designSystemSummaries: PT_BR_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: PT_BR_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: PT_BR_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: PT_BR_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: PT_BR_PROMPT_TEMPLATE_COPY,
  },
  ar: {
    skillCopy: AR_SKILL_COPY,
    designSystemSummaries: AR_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: AR_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: AR_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: AR_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: AR_PROMPT_TEMPLATE_COPY,
  },
  fa: {
    skillCopy: FA_SKILL_COPY,
    designSystemSummaries: FA_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: FA_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: FA_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: FA_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: FA_PROMPT_TEMPLATE_COPY,
  },
  ko: {
    skillCopy: KO_SKILL_COPY,
    designSystemSummaries: KO_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: KO_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: KO_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: KO_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: KO_PROMPT_TEMPLATE_COPY,
  },
  pl: {
    skillCopy: PL_SKILL_COPY,
    designSystemSummaries: PL_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: PL_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: PL_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: PL_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: PL_PROMPT_TEMPLATE_COPY,
  },
  hu: {
    skillCopy: HU_SKILL_COPY,
    designSystemSummaries: HU_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: HU_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: HU_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: HU_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: HU_PROMPT_TEMPLATE_COPY,
  },
  uk: {
    skillCopy: UK_SKILL_COPY,
    designSystemSummaries: UK_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: UK_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: UK_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: UK_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: UK_PROMPT_TEMPLATE_COPY,
  },
  tr: {
    skillCopy: TR_SKILL_COPY,
    designSystemSummaries: TR_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: TR_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: TR_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: TR_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: TR_PROMPT_TEMPLATE_COPY,
  },
  th: {
    skillCopy: TH_SKILL_COPY,
    designSystemSummaries: TH_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: TH_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: TH_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: TH_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: TH_PROMPT_TEMPLATE_COPY,
  },
  it: {
    skillCopy: IT_SKILL_COPY,
    designSystemSummaries: IT_DESIGN_SYSTEM_SUMMARIES,
    designSystemCategories: IT_DESIGN_SYSTEM_CATEGORIES,
    promptTemplateCategories: IT_PROMPT_TEMPLATE_CATEGORIES,
    promptTemplateTags: IT_PROMPT_TEMPLATE_TAGS,
    promptTemplateCopy: IT_PROMPT_TEMPLATE_COPY,
  },
};

function buildLocalizedContentIds(content: LocalizedContentBundle): LocalizedContentIds {
  return {
    skills: Object.keys(content.skillCopy),
    designSystems: Object.keys(content.designSystemSummaries),
    designSystemCategories: Object.keys(content.designSystemCategories),
    promptTemplates: Object.keys(content.promptTemplateCopy),
    promptTemplateCategories: Object.keys(content.promptTemplateCategories),
    promptTemplateTags: Object.keys(content.promptTemplateTags),
  };
}

export const LOCALIZED_CONTENT_IDS = {
  de: buildLocalizedContentIds(LOCALIZED_CONTENT.de!),
  ru: buildLocalizedContentIds(LOCALIZED_CONTENT.ru!),
  fr: buildLocalizedContentIds(LOCALIZED_CONTENT.fr!),
} satisfies Record<'de' | 'ru' | 'fr', LocalizedContentIds>;

export const GERMAN_CONTENT_IDS = LOCALIZED_CONTENT_IDS.de;
export const RUSSIAN_CONTENT_IDS = LOCALIZED_CONTENT_IDS.ru;
export const FRENCH_CONTENT_IDS = LOCALIZED_CONTENT_IDS.fr;

// True when a locale resolves a built-in-content bundle — either its own
// registered bundle or an intentional script fallback (zh-TW -> zh-CN). When
// false, built-in skill / design-system / prompt-template copy renders in
// English for that locale. Every supported non-English locale should be true.
export function hasLocalizedContent(locale: Locale): boolean {
  return getLocalizedContent(locale) !== undefined;
}

function getLocalizedContent(locale: Locale): LocalizedContentBundle | undefined {
  const direct = LOCALIZED_CONTENT[locale];
  if (direct) return direct;
  // Traditional Chinese reuses the Simplified Chinese content tables when no
  // dedicated zh-TW bundle exists, matching the zh fallback in
  // `localizedRecordValue` so built-in content stays Chinese instead of
  // silently rendering English.
  if (locale.startsWith('zh')) return LOCALIZED_CONTENT['zh-CN'];
  return undefined;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function localizedRecordValue(
  locale: Locale,
  values: Record<string, string> | undefined,
  options: { includeEnglishFallback?: boolean } = {},
): string | undefined {
  if (!values) return undefined;
  if (values[locale]) return values[locale];
  if (locale === 'zh-TW' && values['zh-CN']) return values['zh-CN'];
  if (locale.startsWith('zh') && values['zh-CN']) return values['zh-CN'];
  if (options.includeEnglishFallback !== false && values.en) return values.en;
  return undefined;
}

export function localizeSkillName(locale: Locale, skill: SkillSummary): string {
  return localizedRecordValue(locale, skill.displayName) ?? skill.name;
}

export function localizeSkillPrompt(locale: Locale, skill: SkillSummary): string | undefined {
  const inline = localizedRecordValue(locale, skill.examplePromptI18n, {
    includeEnglishFallback: false,
  });
  if (inline) return inline;
  const translated = getLocalizedContent(locale)?.skillCopy[skill.id]?.examplePrompt;
  if (translated) return translated;
  const fallback = localizedRecordValue(locale, skill.examplePromptI18n);
  if (fallback) return fallback;
  return skill.examplePrompt ? normalizeText(skill.examplePrompt) : undefined;
}

export function localizeSkillDescription(locale: Locale, skill: SkillSummary): string {
  const inline = localizedRecordValue(locale, skill.descriptionI18n, {
    includeEnglishFallback: false,
  });
  if (inline) return inline;
  const translated = getLocalizedContent(locale)?.skillCopy[skill.id]?.description;
  if (translated) return translated;
  const fallback = localizedRecordValue(locale, skill.descriptionI18n);
  if (fallback) return fallback;
  return normalizeText(skill.description);
}

export function localizeDesignSystemSummary(
  locale: Locale,
  system: DesignSystemSummary,
): string {
  const translated = getLocalizedContent(locale)?.designSystemSummaries[system.id];
  if (translated) return translated;
  return system.summary || system.category || '';
}

export function localizeDesignSystemCategory(locale: Locale, category: string): string {
  return getLocalizedContent(locale)?.designSystemCategories[category] ?? category;
}

export function localizePromptTemplateCategory(locale: Locale, category: string): string {
  return getLocalizedContent(locale)?.promptTemplateCategories[category] ?? category;
}

export function localizePromptTemplateSummary(
  locale: Locale,
  template: PromptTemplateSummary,
): PromptTemplateSummary {
  const content = getLocalizedContent(locale);
  if (!content) return template;
  const translated = content.promptTemplateCopy[template.id];
  const tags = template.tags?.map((tag) => content.promptTemplateTags[tag] ?? tag);
  return {
    ...template,
    title: translated?.title ?? template.title,
    summary: translated?.summary ?? template.summary,
    category: localizePromptTemplateCategory(locale, template.category || 'General'),
    tags,
  };
}
