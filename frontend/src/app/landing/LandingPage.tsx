import React, { useState, useEffect, useRef } from "react";
import * as Accordion from "@radix-ui/react-accordion";
import {
  ChevronDown, Clock, Globe, Activity, Wifi, QrCode,
  Phone, Calendar, Users, FileText, Layers, Search, Star,
  Sun, Moon,
} from "lucide-react";
import { Button }  from "../components/ui/Button";
import { Chip }    from "../components/ui/Chip";
import { Avatar }  from "../components/ui/avatar";
import { Ticket }  from "../components/ui/Ticket";

// ── Types ─────────────────────────────────────────────────────────────────────

type Lang = "en" | "fr" | "ar";

interface Str {
  nav:   { howItWorks: string; forClinics: string; languages: string; help: string; signIn: string };
  hero:  { h1: string; sub: string; cta1: string; cta2: string; langNote: string };
  mockup: {
    specialty:   string;
    doctorName:  string;
    statWaiting: string;
    statAvgWait: string;
    statSeen:    string;
    inConsult:   string;
    nameConsult: string;
    namesQueue:  [string, string, string, string];
  };
  bento: { h: [string, string, string]; cards: Array<{ number: string; label: string; trend: string }> };
  how:   { h: string; steps: Array<{ title: string; desc: string }> };
  clinics: { h: string; chartLabel: string; benefits: Array<{ label: string; desc: string }> };
  quotes:  { h: [string, string, string]; items: Array<{ quote: string; name: string; role: string; rtl?: true }> };
  faq:     { h: [string, string, string]; contact: string; arrow: string; items: Array<{ q: string; a: string }> };
  cta:     { h: [string, string, string]; cta1: string; cta2: string };
  footer:  { q: [string, string, string]; contact: string; back: string; copy: string };
}

// ── Strings ───────────────────────────────────────────────────────────────────

const STRINGS: Record<Lang, Str> = {
  en: {
    nav: { howItWorks: "How it works", forClinics: "For clinics", languages: "Languages", help: "Help", signIn: "Sign in" },
    hero: {
      h1:   "Come when it's your turn.",
      sub:  "Book a doctor or a machine, send your documents from home, and follow the queue live.\nSehaty tells you when to leave the house.",
      cta1: "Book an appointment", cta2: "I run a clinic",
      langNote: "Free for patients · Works on any phone · العربية · Français · English",
    },
    mockup: {
      specialty:   "General practice",
      doctorName:  "Dr. Amina Benali",
      statWaiting: "Waiting",
      statAvgWait: "Average wait",
      statSeen:    "Seen today",
      inConsult:   "In consultation",
      nameConsult: "Youssef El Amrani",
      namesQueue:  ["Fatima Ouhammou", "Karim Mansouri", "Sara Benhaddou", "Hassan El Fassi"],
    },
    bento: {
      h: ["Everything a clinic ", "needs", ", in one place"],
      cards: [
        { number: "0",    label: "wasted trips for a missing document",      trend: "⊘ eliminated"    },
        { number: "40",   label: "minutes saved per patient, every visit",   trend: "↑ 18% this month" },
        { number: "3",    label: "languages: Arabic, French, English",       trend: "↗ expanding"     },
        { number: "12",   label: "minutes average consultation",             trend: "↓ 8 min shorter"  },
        { number: "99.9%",label: "uptime — always there when you need it",   trend: "● live"          },
        { number: "1",    label: "QR code to check in — that's all",         trend: "↑ 94% use it"    },
      ],
    },
    how: {
      h: "How it works",
      steps: [
        { title: "Find a doctor or a machine",               desc: "Search by name, specialty or availability. See real waiting times before you book." },
        { title: "Send your documents",                      desc: "Upload your CIN, tests or prescriptions from your phone. No printing, no carrying files." },
        { title: "Get approved in a live chat",              desc: "The receptionist reviews your file and confirms you. Takes under two minutes." },
        { title: "Check in with your QR and watch the queue", desc: "Arrive, scan your code, and watch your ticket live. We tell you when it's your turn." },
      ],
    },
    clinics: {
      h: "A calmer clinic, for everyone",
      chartLabel: "Patients seen this week",
      benefits: [
        { label: "Fewer phone calls",               desc: "Patients book, reschedule and cancel online — no hold music." },
        { label: "Fewer no-shows",                  desc: "Automated reminders and document checks cut no-shows by half." },
        { label: "A calmer waiting room",            desc: "Patients know their place in the queue and arrive at the right time." },
        { label: "Documents checked before arrival", desc: "Nothing is missing on the day of the appointment." },
        { label: "One dashboard for everyone",       desc: "Doctors, machines and staff all work from the same view." },
      ],
    },
    quotes: {
      h: ["Loved by ", "patients", " and staff"],
      items: [
        { quote: "I used to wait two hours not knowing if I was next. Now I watch the queue from the café downstairs.",       name: "Nadia Tazi",       role: "Patient"                },
        { quote: "The document upload saved me a second appointment. Everything was ready when I arrived.",                   name: "Youssef El Amrani", role: "Patient"                },
        { quote: "The dashboard replaced three spreadsheets and a whiteboard. My mornings are calmer.",                       name: "Dr. Amina Benali",  role: "General practitioner"   },
        { quote: "كنت أنتظر ساعات دون أن أعرف متى يأتي دوري. الآن أتابع قائمة الانتظار من هاتفي وأصل في الوقت المناسب.", name: "سارة العمراني",    role: "مريضة", rtl: true        },
        { quote: "Setting up the clinic took one afternoon. Staff training took less than an hour.",                          name: "Hassan Ouali",      role: "Clinic administrator"   },
      ],
    },
    faq: {
      h: ["Questions about ", "Sehaty", ""],
      contact: "Contact us", arrow: "→",
      items: [
        { q: "Is my medical information private?",    a: "Yes. Your data is encrypted and stored in Morocco under Law 09-08. Only your doctor can read your file — not the clinic administrator, not us." },
        { q: "Do I need to install an app?",          a: "No. Sehaty runs in your browser. On Android and iOS you can add it to your home screen in one tap — it works like an app but without the download." },
        { q: "What if I don't have a smartphone?",    a: "You can book by phone and check in at the kiosk in the clinic. Staff can pull up your ticket from the desk." },
        { q: "Can I book for my parents?",            a: "Yes. You can manage appointments for family members from your account. Each person has a separate record." },
        { q: "What happens if I arrive late?",        a: "Your ticket moves to the end of the queue automatically. You can see your new position in the app. After 30 minutes, staff may cancel the appointment." },
        { q: "Is it free?",                           a: "Free for patients, always. Clinics pay a flat monthly fee with no per-appointment charge." },
      ],
    },
    cta:    { h: ["Ready to stop ", "waiting", "?"], cta1: "Book an appointment", cta2: "I'm a clinic" },
    footer: {
      q: ["Questions? ", "Talk to us", ""], contact: "Contact us", back: "Back to top ↑",
      copy: "© 2026 Sehaty · Made at 42 Network",
    },
  },

  fr: {
    nav: { howItWorks: "Comment ça marche", forClinics: "Pour les cliniques", languages: "Langues", help: "Aide", signIn: "Se connecter" },
    hero: {
      h1:   "Venez quand c'est votre tour.",
      sub:  "Réservez un médecin ou une machine, envoyez vos documents depuis chez vous, et suivez la file en direct.\nSehaty vous dit quand partir.",
      cta1: "Prendre rendez-vous", cta2: "Je gère une clinique",
      langNote: "Gratuit pour les patients · Fonctionne sur tout téléphone · العربية · Français · English",
    },
    mockup: {
      specialty:   "Médecine générale",
      doctorName:  "Dr. Amina Benali",
      statWaiting: "En attente",
      statAvgWait: "Temps moyen",
      statSeen:    "Vus aujourd'hui",
      inConsult:   "En consultation",
      nameConsult: "Youssef El Amrani",
      namesQueue:  ["Fatima Ouhammou", "Karim Mansouri", "Sara Benhaddou", "Hassan El Fassi"],
    },
    bento: {
      h: ["Tout ce dont une clinique ", "a besoin", ", en un seul endroit"],
      cards: [
        { number: "0",     label: "déplacements inutiles pour un document manquant", trend: "⊘ éliminés"       },
        { number: "40",    label: "minutes économisées par patient, chaque visite",  trend: "↑ 18% ce mois"    },
        { number: "3",     label: "langues : arabe, français, anglais",              trend: "↗ en expansion"   },
        { number: "12",    label: "minutes de consultation en moyenne",              trend: "↓ 8 min de moins"  },
        { number: "99,9%", label: "disponibilité — toujours là quand vous avez besoin", trend: "● en direct"  },
        { number: "1",     label: "QR code pour s'enregistrer — c'est tout",         trend: "↑ 94% l'utilisent"},
      ],
    },
    how: {
      h: "Comment ça marche",
      steps: [
        { title: "Trouver un médecin ou un appareil",           desc: "Cherchez par nom, spécialité ou disponibilité. Voyez les temps d'attente réels avant de réserver." },
        { title: "Envoyer vos documents",                       desc: "Déposez votre CIN, analyses ou ordonnances depuis votre téléphone. Aucune impression nécessaire." },
        { title: "Être validé en chat direct",                  desc: "La réceptionniste examine votre dossier et vous confirme. Moins de deux minutes." },
        { title: "S'enregistrer avec votre QR et suivre la file", desc: "Arrivez, scannez votre code, et regardez votre ticket en direct. Nous vous prévenons quand c'est votre tour." },
      ],
    },
    clinics: {
      h: "Une clinique plus sereine, pour tous",
      chartLabel: "Patients vus cette semaine",
      benefits: [
        { label: "Moins d'appels téléphoniques",  desc: "Les patients réservent, modifient et annulent en ligne — plus de musique d'attente." },
        { label: "Moins d'absences",              desc: "Les rappels automatiques et la vérification des documents réduisent les absences de moitié." },
        { label: "Une salle d'attente plus apaisée", desc: "Les patients connaissent leur place dans la file et arrivent au bon moment." },
        { label: "Documents vérifiés avant la visite", desc: "Rien ne manque le jour du rendez-vous." },
        { label: "Un seul tableau de bord",       desc: "Médecins, appareils et personnel travaillent tous depuis la même vue." },
      ],
    },
    quotes: {
      h: ["Apprécié par les ", "patients", " et le personnel"],
      items: [
        { quote: "J'attendais deux heures sans savoir si j'étais le suivant. Maintenant je suis la file depuis le café en bas.", name: "Nadia Tazi",       role: "Patiente"               },
        { quote: "Le dépôt de documents m'a évité un deuxième rendez-vous. Tout était prêt quand je suis arrivé.",              name: "Youssef El Amrani", role: "Patient"                },
        { quote: "Le tableau de bord a remplacé trois tableurs et un tableau blanc. Mes matinées sont plus calmes.",            name: "Dr. Amina Benali",  role: "Médecin généraliste"    },
        { quote: "كنت أنتظر ساعات دون أن أعرف متى يأتي دوري. الآن أتابع قائمة الانتظار من هاتفي وأصل في الوقت المناسب.", name: "سارة العمراني",    role: "مريضة", rtl: true        },
        { quote: "La mise en place a pris un après-midi. La formation du personnel a pris moins d'une heure.",                  name: "Hassan Ouali",      role: "Administrateur de clinique" },
      ],
    },
    faq: {
      h: ["Questions sur ", "Sehaty", ""],
      contact: "Nous contacter", arrow: "→",
      items: [
        { q: "Mes informations médicales sont-elles privées ?",  a: "Oui. Vos données sont chiffrées et stockées au Maroc conformément à la loi 09-08. Seul votre médecin peut lire votre dossier." },
        { q: "Dois-je installer une application ?",              a: "Non. Sehaty fonctionne dans votre navigateur. Sur Android et iOS, vous pouvez l'ajouter à votre écran d'accueil en un geste." },
        { q: "Et si je n'ai pas de smartphone ?",                a: "Vous pouvez réserver par téléphone et vous enregistrer au kiosque de la clinique. Le personnel peut afficher votre ticket depuis le bureau." },
        { q: "Puis-je réserver pour mes parents ?",              a: "Oui. Vous pouvez gérer les rendez-vous des membres de votre famille depuis votre compte. Chaque personne a un dossier séparé." },
        { q: "Que se passe-t-il si j'arrive en retard ?",        a: "Votre ticket passe automatiquement en fin de file. Au-delà de 30 minutes de retard, le personnel peut annuler le rendez-vous." },
        { q: "Est-ce gratuit ?",                                 a: "Gratuit pour les patients, toujours. Les cliniques paient un forfait mensuel fixe sans frais par consultation." },
      ],
    },
    cta:    { h: ["Prêt à arrêter ", "d'attendre", " ?"], cta1: "Prendre rendez-vous", cta2: "Je suis une clinique" },
    footer: {
      q: ["Des questions ? ", "Parlez-nous", ""], contact: "Nous contacter", back: "Haut de page ↑",
      copy: "© 2026 Sehaty · Fait au réseau 42",
    },
  },

  ar: {
    nav: { howItWorks: "كيف يعمل", forClinics: "للعيادات", languages: "اللغات", help: "مساعدة", signIn: "تسجيل الدخول" },
    hero: {
      h1:   "تعال عندما يحين دورك",
      sub:  "احجز طبيبا أو جهازا، أرسل وثائقك من البيت، وتابع الانتظار مباشرة.\nصحتي يخبرك متى تخرج.",
      cta1: "احجز موعدك", cta2: "أدير عيادة",
      langNote: "مجاني للمرضى · يعمل على أي هاتف · العربية · Français · English",
    },
    mockup: {
      specialty:   "طب عام",
      doctorName:  "الدكتورة أمينة بنعلي",
      statWaiting: "في الانتظار",
      statAvgWait: "متوسط الانتظار",
      statSeen:    "تم استقبالهم اليوم",
      inConsult:   "في الاستشارة",
      nameConsult: "يوسف العمراني",
      namesQueue:  ["فاطمة أوهامو", "كريم منصوري", "سارة بنحدو", "حسن الفاسي"],
    },
    bento: {
      h: ["كل ما تحتاجه العيادة ", "في مكان واحد", ""],
      cards: [
        { number: "0",     label: "رحلات ضائعة بسبب وثيقة مفقودة",       trend: "⊘ تم القضاء عليها"    },
        { number: "40",    label: "دقيقة موفَّرة لكل مريض في كل زيارة",  trend: "↑ 18% هذا الشهر"     },
        { number: "3",     label: "لغات: العربية والفرنسية والإنجليزية",  trend: "↗ قيد التوسع"        },
        { number: "12",    label: "دقيقة متوسط الاستشارة",                trend: "↓ أقل بـ 8 دقائق"    },
        { number: "99.9%", label: "وقت التشغيل — دائمًا في خدمتك",       trend: "● مباشر"              },
        { number: "1",     label: "رمز QR للتسجيل عند الوصول — هذا كل شيء", trend: "↑ 94% يستخدمونه" },
      ],
    },
    how: {
      h: "كيف يعمل",
      steps: [
        { title: "ابحث عن طبيب أو جهاز",                desc: "ابحث بالاسم أو التخصص أو التوفر. اطّلع على أوقات الانتظار الحقيقية قبل الحجز." },
        { title: "أرسل وثائقك",                          desc: "حمِّل بطاقة التعريف الوطنية أو التحاليل أو الوصفات من هاتفك. لا حاجة للطباعة." },
        { title: "احصل على الموافقة عبر دردشة مباشرة",  desc: "تراجع المستقبِلة ملفك وتؤكد لك الموعد. يستغرق الأمر أقل من دقيقتين." },
        { title: "سجّل دخولك بـ QR وتابع قائمة الانتظار", desc: "اصل، امسح الرمز، وتابع تذكرتك مباشرةً. سنُعلمك حين يأتي دورك." },
      ],
    },
    clinics: {
      h: "عيادة أكثر هدوءًا للجميع",
      chartLabel: "المرضى المُستقبَلون هذا الأسبوع",
      benefits: [
        { label: "مكالمات أقل",                    desc: "يحجز المرضى ويعدّلون ويلغون عبر الإنترنت — لا موسيقى انتظار." },
        { label: "غيابات أقل",                     desc: "تُخفِّض التذكيرات التلقائية والتحقق من الوثائق الغيابات إلى النصف." },
        { label: "غرفة انتظار أهدأ",               desc: "يعرف المرضى مكانهم في القائمة ويصلون في الوقت المناسب." },
        { label: "وثائق مفحوصة قبل الوصول",        desc: "لا شيء ناقص في يوم الموعد." },
        { label: "لوحة تحكم واحدة للجميع",          desc: "يعمل الأطباء والأجهزة والموظفون من نفس الواجهة." },
      ],
    },
    quotes: {
      h: ["يحبه ", "المرضى", " والموظفون"],
      items: [
        { quote: "كنت أنتظر ساعتين دون أن أعرف إن كنت التالي. الآن أتابع القائمة من المقهى في الطابق السفلي.",           name: "نادية تازي",      role: "مريضة"              },
        { quote: "رفع الوثائق أنقذني من موعد ثانٍ. كل شيء كان جاهزًا حين وصلت.",                                       name: "يوسف العمراني",    role: "مريض"               },
        { quote: "لوحة التحكم أغنت عن ثلاث جداول بيانات ولوح أبيض. صباحاتي أكثر هدوءًا.",                              name: "الدكتورة أمينة بنعلي", role: "طبيبة عامة"     },
        { quote: "I used to wait two hours not knowing if I was next. Now I watch the queue from the café downstairs.", name: "Nadia Tazi",       role: "Patient"            },
        { quote: "Setting up the clinic took one afternoon. Staff training took less than an hour.",                    name: "Hassan Ouali",     role: "Clinic administrator" },
      ],
    },
    faq: {
      h: ["أسئلة عن ", "صحّتي", ""],
      contact: "تواصل معنا", arrow: "←",
      items: [
        { q: "هل معلوماتي الطبية خاصة؟",             a: "نعم. بياناتك مشفرة ومخزنة في المغرب وفق القانون 09-08. طبيبك وحده يمكنه الاطلاع على ملفك." },
        { q: "هل أحتاج إلى تثبيت تطبيق؟",           a: "لا. صحّتي يعمل في متصفحك. على Android وiOS يمكنك إضافته إلى الشاشة الرئيسية بنقرة واحدة." },
        { q: "ماذا لو لم يكن لديّ هاتف ذكي؟",       a: "يمكنك الحجز هاتفيًا والتسجيل في كشك العيادة. يمكن للموظفين عرض تذكرتك من مكتبهم." },
        { q: "هل يمكنني الحجز لوالديَّ؟",            a: "نعم. يمكنك إدارة مواعيد أفراد عائلتك من حسابك. لكل شخص ملفه المستقل." },
        { q: "ماذا يحدث إذا تأخرت؟",                a: "تنتقل تذكرتك تلقائيًا إلى آخر القائمة. بعد 30 دقيقة، قد يلغي الموظفون الموعد." },
        { q: "هل هو مجاني؟",                         a: "مجاني للمرضى دائمًا. تدفع العيادات رسومًا شهرية ثابتة بدون أي تكلفة لكل موعد." },
      ],
    },
    cta:    { h: ["مستعد للتوقف عن ", "الانتظار", "؟"], cta1: "احجز موعدًا", cta2: "أنا عيادة" },
    footer: {
      q: ["أسئلة؟ ", "تحدّث معنا", ""], contact: "تواصل معنا", back: "↑ العودة إلى الأعلى",
      copy: "© 2026 صحّتي · صُنع في شبكة 42",
    },
  },
};

// ── CSS ───────────────────────────────────────────────────────────────────────

const STYLES = `
@keyframes blob-a { from { transform: translate(0,0) scale(1); } to { transform: translate(4%,8%) scale(1.08); } }
@keyframes blob-b { from { transform: translate(0,0) scale(1.04); } to { transform: translate(-5%,6%) scale(0.96); } }
@media (prefers-reduced-motion: no-preference) {
  .blob-a { animation: blob-a 22s ease-in-out infinite alternate; }
  .blob-b { animation: blob-b 28s ease-in-out infinite alternate; }
}
.bento-grid { display:grid; gap:16px; grid-template-columns:1fr; }
@media (min-width:768px)  { .bento-grid { grid-template-columns:repeat(2,1fr); } }
@media (min-width:1024px) {
  .bento-grid { grid-template-columns:repeat(3,1fr); }
  .bento-c0 { grid-column:1; grid-row:1; }
  .bento-feat { grid-column:2; grid-row:1/span 2; }
  .bento-c2 { grid-column:3; grid-row:1; }
  .bento-c3 { grid-column:1; grid-row:2; }
  .bento-c4 { grid-column:3; grid-row:2; }
  .bento-c5 { grid-column:1; grid-row:3; }
}
@keyframes acc-open  { from { height:0; }                               to { height:var(--radix-accordion-content-height); } }
@keyframes acc-close { from { height:var(--radix-accordion-content-height); } to { height:0; } }
.acc-content { overflow:hidden; }
.acc-content[data-state="open"]   { animation: acc-open  0.22s ease-out; }
.acc-content[data-state="closed"] { animation: acc-close 0.22s ease-out; }
.quotes-row::-webkit-scrollbar { display:none; }
.quotes-row { -ms-overflow-style:none; scrollbar-width:none; }
@keyframes hero-in {
  from { opacity:0; transform:translateY(12px); filter:blur(4px); }
  to   { opacity:1; transform:translateY(0);    filter:blur(0);   }
}
@media (prefers-reduced-motion: no-preference) {
  .hero-h1   { animation: hero-in 0.5s ease both 80ms;  }
  .hero-sub  { animation: hero-in 0.5s ease both 160ms; }
  .hero-cta  { animation: hero-in 0.5s ease both 240ms; }
  .hero-note { animation: hero-in 0.5s ease both 320ms; }
}
/* Theme colour transition — background and colour only, nothing else animates */
html { transition: background-color 200ms, color 200ms; }
.nav-pill { transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease, max-width 0.3s ease; }
@media (prefers-reduced-motion: reduce) { .nav-pill { transition: none; } }
.hero-grid { display: grid; grid-template-columns: 1fr; }
@media (min-width: 1024px) {
  .hero-grid { grid-template-columns: 45fr 55fr; align-items: center; }
}
@keyframes lang-in {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
.lang-card { animation: lang-in 0.12s ease both; }
@media (prefers-reduced-motion: reduce) { .lang-card { animation: none; } }
`;

// ── Fonts ─────────────────────────────────────────────────────────────────────

const FF = {
  tajawal: "'Tajawal', sans-serif",
  plex:    "'IBM Plex Sans Arabic', sans-serif",
  mono:    "'IBM Plex Mono', monospace",
  serif:   "'Instrument Serif', serif",
  ruqaa:   "'Aref Ruqaa', serif",
} as const;

// ── Language cycling + AR typography helpers ──────────────────────────────────

const LANG_OPTS: Array<{ code: Lang; native: string; label: string; script: string }> = [
  { code: "en", native: "EN", label: "English",  script: "Latin"  },
  { code: "fr", native: "FR", label: "Français", script: "Latin"  },
  { code: "ar", native: "ع",  label: "العربية",  script: "Arabic" },
];

function h1Size(lang: Lang): string {
  return lang === "ar" ? "clamp(2.6rem, 5.94vw, 4.32rem)" : "clamp(2.4rem, 5.5vw, 4rem)";
}
function h2Size(lang: Lang): string {
  return lang === "ar" ? "clamp(1.94rem, 3.78vw, 2.7rem)" : "clamp(1.8rem, 3.5vw, 2.5rem)";
}
function lh(lang: Lang, base: number): number {
  return lang === "ar" ? base + 0.15 : base;
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

function useVisible(threshold = 0.1) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { setVisible(true); return; }
    const el = ref.current; if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
}

function useCountUp(target: number, active: boolean) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { setVal(target); return; }
    const dur = 1200, start = Date.now();
    const tick = () => {
      const p = Math.min((Date.now() - start) / dur, 1);
      setVal(Math.round((1 - Math.pow(1 - p, 3)) * target));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target, active]);
  return val;
}

// ── Atoms ─────────────────────────────────────────────────────────────────────

function AccentWord({ text, lang }: { text: string; lang: Lang }) {
  return (
    <em style={{ fontStyle: lang === "ar" ? "normal" : "italic", fontFamily: lang === "ar" ? FF.ruqaa : FF.serif, fontSize: "inherit", lineHeight: "inherit", fontWeight: lang === "ar" ? 400 : undefined }}>
      {text}
    </em>
  );
}

function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const { ref, visible } = useVisible();
  return (
    <div ref={ref} style={{ opacity: visible ? 1 : 0, transform: visible ? "none" : "translateY(12px)", transition: `opacity 0.4s ease ${delay}ms, transform 0.4s ease ${delay}ms` }}>
      {children}
    </div>
  );
}

function BlobBg({ dim = false }: { dim?: boolean }) {
  const base: React.CSSProperties = { position: "absolute", borderRadius: "50%", filter: "blur(90px)", pointerEvents: "none" };
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
      <div className="blob-a" style={{ ...base, top: "-20%", insetInlineStart: "-10%", width: "55%", aspectRatio: "1", background: "radial-gradient(circle, var(--mint) 0%, transparent 70%)", opacity: dim ? 0.25 : 0.42 }} />
      <div className="blob-b" style={{ ...base, top: "-15%", insetInlineEnd: "-8%",  width: "48%", aspectRatio: "1", background: "radial-gradient(circle, var(--spring) 0%, transparent 70%)", opacity: dim ? 0.15 : 0.22 }} />
    </div>
  );
}

function SehatyMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" style={{ flexShrink: 0 }}>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * 45) * Math.PI / 180;
        return <line key={i} x1="11" y1="11" x2={11 + Math.cos(a) * 9} y2={11 + Math.sin(a) * 9} stroke="var(--spring)" strokeWidth="2.5" strokeLinecap="round" />;
      })}
    </svg>
  );
}

function Sparkline() {
  const data = [82, 91, 78, 95, 88, 103, 97];
  const min = Math.min(...data), max = Math.max(...data), W = 200, H = 56;
  const pts = data.map((v, i): [number, number] => [(i / (data.length - 1)) * W, H - ((v - min) / (max - min)) * (H - 6)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${y}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} aria-hidden="true">
      <path d={`${line} L ${W} ${H} L 0 ${H} Z`} fill="var(--mint-pale)" />
      <path d={line} fill="none" stroke="var(--spring)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill="var(--spring)" />
    </svg>
  );
}

function WeeklyBarChart() {
  const data = [23, 31, 28, 35, 42, 38, 44];
  const days = ["L","M","M","J","V","S","D"];
  const max = 50, BW = 14, GAP = 7, H = 52;
  const TW = (BW + GAP) * 7 - GAP;
  return (
    <svg viewBox={`0 0 ${TW} ${H + 14}`} style={{ width: "100%", height: "auto", display: "block" }} aria-hidden="true">
      {data.map((v, i) => {
        const bh = (v / max) * H, x = i * (BW + GAP);
        return (
          <g key={i}>
            <rect x={x} y={H - bh} width={BW} height={bh} rx="3" fill="var(--spring)" opacity="0.85" />
            <text x={x + BW / 2} y={H + 12} textAnchor="middle" style={{ fontFamily: FF.mono, fontSize: "8px", fill: "var(--slate)" }}>{days[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}

function StepPreview({ step }: { step: 1 | 2 | 3 | 4 }) {
  const wrap: React.CSSProperties = { background: "var(--fog)", borderRadius: "12px", height: "128px", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: "var(--space-4)" };
  if (step === 1) return (
    <div style={wrap}>
      <div style={{ width: "78%", display: "flex", flexDirection: "column", gap: "6px" }}>
        <div style={{ height: "28px", borderRadius: "999px", border: "1px solid var(--line-strong)", background: "var(--paper)", display: "flex", alignItems: "center", paddingInline: "10px", gap: "6px" }}>
          <Search size={11} style={{ color: "var(--slate)", flexShrink: 0 }} />
          <div style={{ flex: 1, height: "1px", background: "var(--line-strong)", opacity: 0.4 }} />
        </div>
        {["Cardiologie — Dr. Benali", "Médecine générale"].map(s => (
          <div key={s} style={{ height: "26px", borderRadius: "8px", background: "var(--paper)", border: "1px solid var(--line)", display: "flex", alignItems: "center", paddingInline: "8px" }}>
            <span style={{ fontFamily: FF.plex, fontSize: "10px", color: "var(--forest)" }}>{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
  if (step === 2) return (
    <div style={wrap}>
      <div style={{ width: "78%", display: "flex", flexDirection: "column", gap: "8px" }}>
        {[{ l: "CIN", ok: true }, { l: "Analyse sanguin", ok: true }, { l: "Ordonnance", ok: false }].map(({ l, ok }) => (
          <div key={l} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div style={{ width: "14px", height: "14px", borderRadius: "3px", flexShrink: 0, border: `1.5px solid ${ok ? "var(--spring)" : "var(--line-strong)"}`, background: ok ? "var(--spring)" : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {ok && <span style={{ fontSize: "9px", color: "var(--forest)", fontWeight: 700, lineHeight: 1 }}>✓</span>}
            </div>
            <span style={{ fontFamily: FF.plex, fontSize: "11px", color: ok ? "var(--forest)" : "var(--slate)" }}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
  if (step === 3) return (
    <div style={wrap}>
      <div style={{ width: "86%", display: "flex", flexDirection: "column", gap: "8px" }}>
        <div style={{ alignSelf: "flex-start", background: "var(--paper)", borderRadius: "4px 12px 12px 12px", padding: "7px 10px", border: "1px solid var(--line)", maxWidth: "80%" }}>
          <span style={{ fontFamily: FF.plex, fontSize: "10px", color: "var(--slate)" }}>Votre CIN est en cours de vérification.</span>
        </div>
        <div style={{ alignSelf: "flex-end", background: "var(--forest)", borderRadius: "12px 4px 12px 12px", padding: "7px 10px", maxWidth: "80%" }}>
          <span style={{ fontFamily: FF.plex, fontSize: "10px", color: "var(--spring)" }}>Merci, tout est bon !</span>
        </div>
      </div>
    </div>
  );
  return (
    <div style={wrap}>
      <div style={{ width: "68%", background: "var(--paper)", borderRadius: "10px", border: "1px solid var(--line)", padding: "10px 14px" }}>
        <div style={{ fontFamily: FF.mono, fontSize: "8px", color: "var(--slate)", textTransform: "uppercase", letterSpacing: "0.1em" }}>Médecine générale</div>
        <div style={{ fontFamily: FF.mono, fontSize: "34px", fontWeight: 600, color: "var(--forest)", lineHeight: 1, marginTop: "4px" }}>A047</div>
        <div style={{ fontFamily: FF.plex, fontSize: "10px", color: "var(--slate)", marginTop: "6px" }}>Position 3 · 36 min</div>
      </div>
    </div>
  );
}

// HeroChip removed — hero no longer has a category chip

// ── Nav ───────────────────────────────────────────────────────────────────────

function LangDropdown({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = ref.current?.querySelectorAll<HTMLButtonElement>("[role='option']");
        if (!items) return;
        const idx = Array.from(items).indexOf(document.activeElement as HTMLButtonElement);
        items[(e.key === "ArrowDown" ? idx + 1 : idx - 1 + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const current = LANG_OPTS.find(o => o.code === lang)!;

  return (
    <div ref={ref} style={{ position: "relative" }}>
      {/* Pill trigger — native label + chevron, no globe */}
      <button
        onClick={() => setOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        style={{ display: "flex", alignItems: "center", gap: "4px", fontFamily: FF.mono, fontSize: "12px", fontWeight: 700, letterSpacing: "0.04em", color: "var(--forest)", background: "var(--fog)", border: "1px solid var(--line)", borderRadius: "var(--radius-pill)", padding: "0 10px 0 12px", height: "32px", minHeight: "44px", cursor: "pointer" }}
      >
        {current.native}
        <ChevronDown size={11} aria-hidden="true" style={{ flexShrink: 0, opacity: 0.6 }} />
      </button>

      {/* Dropdown card — rises 8px and fades in */}
      {open && (
        <div
          className="lang-card"
          role="listbox"
          aria-label="Language"
          style={{ position: "absolute", top: "calc(100% + 8px)", insetInlineEnd: 0, background: "var(--paper)", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", boxShadow: "0 8px 32px color-mix(in srgb, var(--forest) 14%, transparent)", zIndex: 200, minWidth: "180px", overflow: "hidden" }}
        >
          {LANG_OPTS.map(({ code, label, script }, i) => {
            const active = lang === code;
            return (
              <button
                key={code}
                role="option"
                aria-selected={active}
                onClick={() => { setLang(code); setOpen(false); }}
                style={{ width: "100%", height: "48px", display: "flex", alignItems: "center", paddingInline: "var(--space-4)", gap: "var(--space-3)", background: active ? "var(--fog)" : "none", border: "none", borderBottom: i < LANG_OPTS.length - 1 ? "1px solid var(--line)" : "none", cursor: "pointer", textAlign: "start" }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: code === "ar" ? FF.tajawal : FF.plex, fontSize: "0.9rem", fontWeight: 600, color: "var(--forest)", lineHeight: 1.2 }}>{label}</div>
                  <div style={{ fontFamily: FF.mono, fontSize: "10px", color: "var(--slate)", marginTop: "2px", letterSpacing: "0.04em" }}>{script}</div>
                </div>
                {active && (
                  <span aria-hidden="true" style={{ color: "var(--spring)", fontWeight: 700, fontSize: "1rem", flexShrink: 0 }}>✓</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ThemeToggle({ theme, onToggle }: { theme: "light" | "dark"; onToggle: () => void }) {
  const isDark = theme === "dark";
  return (
    <button
      onClick={onToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      style={{
        width: "44px", height: "44px",
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "none", border: "none", cursor: "pointer",
        color: "var(--forest)", borderRadius: "var(--radius-pill)",
        flexShrink: 0,
      }}
    >
      {isDark
        ? <Sun  size={18} aria-hidden="true" />
        : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}

function NavPill({ lang, setLang, t, theme, onToggleTheme }: { lang: Lang; setLang: (l: Lang) => void; t: Str; theme: "light" | "dark"; onToggleTheme: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className="nav-pill"
      aria-label="Main navigation"
      style={{
        position: "fixed", top: "16px", left: "50%", transform: "translateX(-50%)",
        zIndex: 100,
        width: "calc(100% - 32px)",
        maxWidth: scrolled ? "600px" : "860px",
        borderRadius: "var(--radius-pill)",
        background: scrolled ? "color-mix(in srgb, var(--paper) 72%, transparent)" : "var(--paper)",
        backdropFilter: scrolled ? "blur(12px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(12px)" : "none",
        border: scrolled ? "1px solid var(--line)" : "1px solid var(--line-strong)",
        boxShadow: scrolled ? "none" : "0 4px 24px color-mix(in srgb, var(--forest) 8%, transparent)",
        display: "flex", justifyContent: "space-between", alignItems: "center",
        height: "56px",
        paddingInline: "var(--space-4)",
      }}
    >
      {/* Logo */}
      <a href="#" style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", textDecoration: "none" }}>
        <SehatyMark />
        <span style={{ fontFamily: FF.tajawal, fontSize: "1.1rem", fontWeight: 600, color: "var(--forest)" }}>Sehaty</span>
      </a>
      {/* End controls: theme toggle + lang dropdown + sign in */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <LangDropdown lang={lang} setLang={setLang} />
        <Button size="sm">{t.nav.signIn}</Button>
      </div>
    </nav>
  );
}

// ── Hero ──────────────────────────────────────────────────────────────────────

// Queue data — static, matches "En consultation" A-046 above
const QUEUE_ROWS = [
  { ticket: "A-047", name: "Fatima Ouhammou",  pos: 1, wait: 8,  hot: true  },
  { ticket: "A-048", name: "Karim Mansouri",   pos: 2, wait: 20, hot: false },
  { ticket: "A-049", name: "Sara Benhaddou",   pos: 3, wait: 32, hot: false },
  { ticket: "A-050", name: "Hassan El Fassi",  pos: 4, wait: 44, hot: false },
];

function HeroSection({ t, lang }: { t: Str; lang: Lang }) {
  const dir = lang === "ar" ? "rtl" : "ltr";
  const panelRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced) return;
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width  - 0.5) * 2;
    const dy = ((e.clientY - rect.top)  / rect.height - 0.5) * 2;
    setTilt({ x: -dy * 3, y: dx * 3 });
  };
  const handleMouseLeave = () => setTilt({ x: 0, y: 0 });

  const dateLocale = lang === "en" ? "en-US" : lang === "fr" ? "fr-MA" : "ar-MA-u-nu-latn";
  const dateStr = new Intl.DateTimeFormat(dateLocale, { weekday: "short", day: "numeric", month: "long" }).format(new Date());

  // label style: mono, 11px, 0.1em tracking, uppercase, --slate
  const labelStyle: React.CSSProperties = {
    fontFamily: FF.mono, fontSize: "11px", letterSpacing: "0.1em",
    textTransform: "uppercase", color: "var(--slate)",
  };

  return (
    <section style={{ position: "relative", background: "var(--paper)", paddingTop: "140px", paddingBottom: "120px", paddingInline: "var(--space-8)", overflow: "hidden" }}>
      {/* Blob */}
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0 }}>
        <BlobBg />
      </div>

      <div className="hero-grid" style={{ position: "relative", zIndex: 1, maxWidth: "1280px", margin: "0 auto", gap: "64px", alignItems: "center" }}>

        {/* ── Text column ── */}
        <div>
          <h1
            className="hero-h1"
            style={{ fontFamily: FF.tajawal, fontSize: h1Size(lang), fontWeight: 700, lineHeight: lh(lang, 1.08), color: "var(--forest)", letterSpacing: "-0.02em", margin: "0 0 20px", textAlign: "start" }}
          >
            {t.hero.h1}
          </h1>

          <div className="hero-sub" style={{ marginBottom: "32px" }}>
            {t.hero.sub.split("\n").map((line, i) => (
              <p key={i} style={{ fontFamily: FF.plex, fontSize: "clamp(1rem, 1.5vw, 1.1rem)", lineHeight: lh(lang, 1.7), color: "var(--slate)", margin: i === 0 ? "0 0 6px" : "0" }}>
                {line}
              </p>
            ))}
          </div>

          <div className="hero-cta" style={{ display: "flex", alignItems: "center", gap: "24px", flexWrap: "wrap", marginBottom: "24px" }}>
            <Button size="lg" variant="primary">{t.hero.cta1}</Button>
            <a href="/for-clinics" style={{ fontFamily: FF.plex, fontSize: "0.95rem", color: "var(--forest)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              {t.hero.cta2}
              <span aria-hidden="true">{dir === "rtl" ? "←" : "→"}</span>
            </a>
          </div>

          <p className="hero-note" style={{ fontFamily: FF.plex, fontSize: "0.8rem", color: "var(--slate)", margin: 0 }}>{t.hero.langNote}</p>
        </div>

        {/* ── Mockup column ── */}
        <div style={{ position: "relative" }}>
          <Reveal delay={160}>
            {/* Dashboard panel */}
            <div
              ref={panelRef}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              style={{
                transition: reduced ? "none" : "transform 400ms ease",
                transform: reduced ? undefined : `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                background: "var(--paper)",
                borderRadius: "var(--radius-card)",
                border: "1px solid var(--line)",
                boxShadow: "0 24px 60px rgba(11,50,19,.10)",
                display: "flex",
                flexDirection: "column",
                padding: "32px",
                gap: "24px",
              }}
            >

              {/* 1. Header row */}
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontFamily: FF.tajawal, fontSize: "18px", fontWeight: 700, color: "var(--forest)", flex: 1, lineHeight: 1.25 }}>
                    {t.mockup.specialty} — {t.mockup.doctorName}
                  </span>
                  {/* Live dot with soft ring */}
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--spring)", flexShrink: 0, boxShadow: "0 0 0 4px color-mix(in srgb, var(--spring) 20%, transparent)" }} />
                  <span style={{ fontFamily: FF.mono, fontSize: "15px", color: "var(--slate)", flexShrink: 0 }}>{dateStr}</span>
                </div>
                <div style={{ height: "1px", background: "var(--line)", marginTop: "24px" }} />
              </div>

              {/* 2. Stat cards */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
                {[
                  { num: "7",  unit: "",    label: t.mockup.statWaiting },
                  { num: "12", unit: " min", label: t.mockup.statAvgWait },
                  { num: "23", unit: "",    label: t.mockup.statSeen    },
                ].map(({ num, unit, label }) => (
                  <div key={label} style={{ background: "var(--fog)", borderRadius: "12px", padding: "20px" }}>
                    <div style={{ fontFamily: FF.mono, fontSize: "clamp(22px, 3vw, 32px)", fontWeight: 600, color: "var(--forest)", lineHeight: 1 }}>
                      {num}<span style={{ fontSize: "15px", fontWeight: 400, color: "var(--slate)" }}>{unit}</span>
                    </div>
                    <div style={{ ...labelStyle, marginTop: "4px" }}>{label}</div>
                  </div>
                ))}
              </div>

              {/* 3. In consultation strip */}
              <div style={{ background: "var(--mint-pale)", borderRadius: "12px", padding: "20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ ...labelStyle, marginBottom: "6px" }}>{t.mockup.inConsult}</div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "12px" }}>
                    <span style={{ fontFamily: FF.mono, fontSize: "15px", fontWeight: 600, color: "var(--forest)" }}>A-046</span>
                    <span style={{ fontFamily: FF.plex, fontSize: "15px", fontWeight: 600, color: "var(--forest)" }}>{t.mockup.nameConsult}</span>
                  </div>
                </div>
                <span style={{ fontFamily: FF.mono, fontSize: "15px", fontWeight: 600, color: "var(--slate)" }}>08:14</span>
              </div>

              {/* 4. Queue rows — fixed 64px height, 4 columns pinned */}
              <div style={{ display: "flex", flexDirection: "column" }}>
                {QUEUE_ROWS.map(({ ticket, pos, wait, hot }, i) => (
                  <div
                    key={ticket}
                    style={{
                      height: "64px",
                      display: "grid",
                      gridTemplateColumns: "72px 1fr 36px 72px 16px",
                      alignItems: "center",
                      gap: "0 12px",
                      borderTop: "1px solid var(--line)",
                    }}
                  >
                    <span style={{ fontFamily: FF.mono, fontSize: "15px", fontWeight: 600, color: "var(--forest)" }}>{ticket}</span>
                    <span style={{ fontFamily: FF.plex, fontSize: "15px", color: "var(--forest)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.mockup.namesQueue[i]}</span>
                    <span style={{ fontFamily: FF.mono, fontSize: "15px", color: "var(--slate)", textAlign: "end" }}>#{pos}</span>
                    <span style={{ fontFamily: FF.mono, fontSize: "15px", color: "var(--slate)", textAlign: "end" }}>~{wait} min</span>
                    <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: hot ? "var(--spring)" : "var(--line-strong)", justifySelf: "center" }} />
                  </div>
                ))}
              </div>

            </div>
          </Reveal>
        </div>

      </div>
    </section>
  );
}


// ── Bento ─────────────────────────────────────────────────────────────────────

const BENTO_ICONS = [<Wifi size={20} />, <Clock size={20} />, <Globe size={20} />, <Activity size={20} />, <Wifi size={20} />, <QrCode size={20} />];
const BENTO_CLASSES = ["bento-c0", "bento-feat", "bento-c2", "bento-c3", "bento-c4", "bento-c5"];

function BentoCard({ number, label, trend, icon, featured, animate, lang }: { number: string; label: string; trend: string; icon: React.ReactNode; featured?: boolean; animate: boolean; lang: Lang }) {
  const num = isNaN(Number(number.replace("%", "").replace(",", "."))) ? null : Number(number.replace(",", ".").replace("%", ""));
  const counted = useCountUp(num ?? 0, animate && num !== null && !number.includes("%"));
  const display = number.includes("%") ? number : num !== null ? String(counted) : number;
  return (
    <div style={{ background: featured ? "var(--mint-pale)" : "var(--paper)", borderRadius: "var(--radius-card)", padding: "var(--space-6)", border: "1px solid var(--line)", boxShadow: "0 8px 32px color-mix(in srgb, var(--forest) 6%, transparent)", display: "flex", flexDirection: "column", gap: "var(--space-4)", height: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-3)" }}>
        <div style={{ color: "var(--slate)" }}>{icon}</div>
        <Chip label={trend} />
      </div>
      {featured && <Sparkline />}
      <div style={{ marginTop: "auto" }}>
        <div style={{ fontFamily: FF.mono, fontSize: "clamp(2rem, 5cqw, 3rem)", fontWeight: 600, color: "var(--forest)", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{display}</div>
        <p style={{ fontFamily: FF.plex, fontSize: "0.9rem", lineHeight: lh(lang, 1.55), color: "var(--slate)", marginTop: "var(--space-2)" }}>{label}</p>
      </div>
    </div>
  );
}

function BentoSection({ t, lang }: { t: Str; lang: Lang }) {
  const { ref, visible } = useVisible(0.15);
  return (
    <section style={{ background: "var(--paper)", padding: "var(--space-16) var(--space-8)" }}>
      <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <Reveal>
          <h2 style={{ fontFamily: FF.tajawal, fontSize: h2Size(lang), fontWeight: 600, color: "var(--forest)", marginBottom: "var(--space-10)", letterSpacing: "-0.01em" }}>
            {t.bento.h[0]}<AccentWord text={t.bento.h[1]} lang={lang} />{t.bento.h[2]}
          </h2>
        </Reveal>
        <div ref={ref} className="bento-grid">
          {t.bento.cards.map((card, i) => (
            <div key={i} className={BENTO_CLASSES[i]} style={{ containerType: "inline-size" }}>
              <BentoCard {...card} icon={BENTO_ICONS[i]} featured={i === 1} animate={visible} lang={lang} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── How It Works ─────────────────────────────────────────────────────────────

function HowSection({ t, lang }: { t: Str; lang: Lang }) {
  return (
    <section style={{ background: "var(--paper)", padding: "var(--space-16) var(--space-8)", borderTop: "1px solid var(--line)" }}>
      <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <Reveal>
          <h2 style={{ fontFamily: FF.tajawal, fontSize: h2Size(lang), fontWeight: 600, color: "var(--forest)", marginBottom: "var(--space-10)", letterSpacing: "-0.01em" }}>{t.how.h}</h2>
        </Reveal>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "var(--space-6)" }}>
          {t.how.steps.map((step, i) => (
            <Reveal key={i} delay={i * 80}>
              <div style={{ background: "var(--fog)", borderRadius: "var(--radius-card)", padding: "var(--space-6)", display: "flex", flexDirection: "column" }}>
                <StepPreview step={(i + 1) as 1 | 2 | 3 | 4} />
                <span style={{ fontFamily: FF.mono, fontSize: "0.7rem", letterSpacing: "0.14em", color: "var(--slate)", textTransform: "uppercase", marginBottom: "var(--space-2)" }}>0{i + 1}</span>
                <h3 style={{ fontFamily: FF.tajawal, fontSize: "1.1rem", fontWeight: 600, color: "var(--forest)", marginBottom: "var(--space-2)", lineHeight: 1.3 }}>{step.title}</h3>
                <p style={{ fontFamily: FF.plex, fontSize: "0.9rem", lineHeight: lh(lang, 1.6), color: "var(--slate)", margin: 0 }}>{step.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── For Clinics ───────────────────────────────────────────────────────────────

const BENEFIT_ICONS = [<Phone size={18} />, <Calendar size={18} />, <Users size={18} />, <FileText size={18} />, <Layers size={18} />];

function ClinicBenefit({ label, desc, icon, last, lang }: { label: string; desc: string; icon: React.ReactNode; last: boolean; lang: Lang }) {
  return (
    <div style={{ display: "flex", gap: "var(--space-4)", padding: "var(--space-4) 0", borderBottom: last ? "none" : "1px solid var(--line)" }}>
      <div style={{ color: "var(--spring)", flexShrink: 0, paddingTop: "2px" }}>{icon}</div>
      <div>
        <p style={{ fontFamily: FF.tajawal, fontSize: "1.05rem", fontWeight: 600, color: "var(--forest)", marginBottom: "2px" }}>{label}</p>
        <p style={{ fontFamily: FF.plex, fontSize: "0.9rem", lineHeight: lh(lang, 1.6), color: "var(--slate)", margin: 0 }}>{desc}</p>
      </div>
    </div>
  );
}

function ClinicsSection({ t, lang }: { t: Str; lang: Lang }) {
  return (
    <section style={{ background: "var(--fog)", padding: "var(--space-16) var(--space-8)" }}>
      <div style={{ maxWidth: "1100px", margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--space-12)", alignItems: "center" }}>
        <Reveal>
          <div style={{ position: "relative" }}>
            <img src="https://images.unsplash.com/photo-1580615633399-a69c661568c9?w=640&h=480&fit=crop&auto=format" alt="" style={{ width: "100%", borderRadius: "var(--radius-card)", objectFit: "cover", height: "380px", display: "block" }} />
            <div style={{ position: "absolute", bottom: "var(--space-6)", insetInlineEnd: "calc(-1 * var(--space-6))", background: "var(--paper)", borderRadius: "var(--radius-card)", padding: "var(--space-4)", border: "1px solid var(--line)", boxShadow: "0 8px 32px color-mix(in srgb, var(--forest) 10%, transparent)", minWidth: "190px" }}>
              <p style={{ fontFamily: FF.plex, fontSize: "0.7rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--slate)", marginBottom: "var(--space-3)" }}>{t.clinics.chartLabel}</p>
              <WeeklyBarChart />
            </div>
          </div>
        </Reveal>
        <Reveal delay={100}>
          <div>
            <h2 style={{ fontFamily: FF.tajawal, fontSize: h2Size(lang), fontWeight: 600, color: "var(--forest)", marginBottom: "var(--space-8)", letterSpacing: "-0.01em" }}>{t.clinics.h}</h2>
            {t.clinics.benefits.map((b, i) => (
              <ClinicBenefit key={i} label={b.label} desc={b.desc} icon={BENEFIT_ICONS[i]} last={i === t.clinics.benefits.length - 1} lang={lang} />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── Testimonials ──────────────────────────────────────────────────────────────

function TestimonialCard({ quote, name, role, featured, rtl, lang }: { quote: string; name: string; role: string; featured?: boolean; rtl?: true; lang: Lang }) {
  return (
    <div dir={rtl ? "rtl" : undefined} style={{ background: "var(--paper)", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", padding: featured ? "var(--space-8)" : "var(--space-6)", boxShadow: featured ? "0 16px 48px color-mix(in srgb, var(--forest) 10%, transparent)" : "none", minWidth: featured ? "340px" : "280px", maxWidth: featured ? "380px" : "300px", flexShrink: 0, display: "flex", flexDirection: "column", gap: "var(--space-4)", scrollSnapAlign: "center" }}>
      {featured && (
        <div style={{ display: "flex", gap: "3px" }}>{Array.from({ length: 5 }, (_, i) => <Star key={i} size={15} fill="var(--spring)" stroke="none" />)}</div>
      )}
      {featured && (
        <img src="https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=340&h=180&fit=crop&auto=format" alt={name} style={{ width: "100%", borderRadius: "12px", objectFit: "cover", height: "140px" }} />
      )}
      <blockquote style={{ fontFamily: rtl ? FF.tajawal : FF.plex, fontSize: featured ? "1.05rem" : "0.9rem", lineHeight: lh(rtl ? "ar" : lang, 1.65), color: "var(--forest)", margin: 0, fontStyle: "normal" }}>
        "{quote}"
      </blockquote>
      <div>
        <p style={{ fontFamily: FF.plex, fontSize: "0.85rem", fontWeight: 600, color: "var(--forest)", margin: 0 }}>{name}</p>
        <p style={{ fontFamily: FF.plex, fontSize: "0.8rem", color: "var(--slate)", margin: 0 }}>{role}</p>
      </div>
    </div>
  );
}

function QuotesSection({ t, lang }: { t: Str; lang: Lang }) {
  return (
    <section style={{ background: "var(--paper)", padding: "var(--space-16) 0" }}>
      <Reveal>
        <div style={{ maxWidth: "1100px", margin: "0 auto var(--space-10)", paddingInline: "var(--space-8)" }}>
          <h2 style={{ fontFamily: FF.tajawal, fontSize: h2Size(lang), fontWeight: 600, color: "var(--forest)", letterSpacing: "-0.01em" }}>
            {t.quotes.h[0]}<AccentWord text={t.quotes.h[1]} lang={lang} />{t.quotes.h[2]}
          </h2>
        </div>
      </Reveal>
      <div className="quotes-row" style={{ display: "flex", gap: "var(--space-6)", overflowX: "auto", paddingInline: "max(var(--space-8), calc((100vw - 1100px) / 2 + var(--space-8)))", paddingBottom: "var(--space-4)", scrollSnapType: "x mandatory", maskImage: "linear-gradient(90deg, transparent, black 12%, black 88%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, black 12%, black 88%, transparent)", alignItems: "center" }}>
        {t.quotes.items.map((item, i) => (
          <TestimonialCard key={i} quote={item.quote} name={item.name} role={item.role} featured={i === 2} rtl={item.rtl} lang={lang} />
        ))}
      </div>
    </section>
  );
}

// ── FAQ ───────────────────────────────────────────────────────────────────────

function FAQSection({ t, lang }: { t: Str; lang: Lang }) {
  const [open, setOpen] = useState("item-0");
  return (
    <section style={{ background: "var(--fog)", padding: "var(--space-16) var(--space-8)" }}>
      <div style={{ maxWidth: "720px", margin: "0 auto" }}>
        <Reveal>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "var(--space-10)", flexWrap: "wrap", gap: "var(--space-4)" }}>
            <h2 style={{ fontFamily: FF.tajawal, fontSize: h2Size(lang), fontWeight: 600, color: "var(--forest)", letterSpacing: "-0.01em", margin: 0 }}>
              {t.faq.h[0]}<AccentWord text={t.faq.h[1]} lang={lang} />{t.faq.h[2]}
            </h2>
            <button style={{ fontFamily: FF.plex, fontSize: "0.9rem", color: "var(--slate)", background: "none", border: "none", cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap" }}>
              {t.faq.contact} {t.faq.arrow}
            </button>
          </div>
        </Reveal>
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", overflow: "hidden" }}>
          <Accordion.Root type="single" value={open} onValueChange={setOpen} collapsible>
            {t.faq.items.map((item, i) => {
              const val = `item-${i}`;
              return (
                <Accordion.Item key={val} value={val} style={{ borderBottom: i < t.faq.items.length - 1 ? "1px solid var(--line)" : "none" }}>
                  <Accordion.Header>
                    <Accordion.Trigger style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--space-6)", background: "none", border: "none", cursor: "pointer", textAlign: "start", minHeight: "64px", gap: "var(--space-4)" }}>
                      <span style={{ fontFamily: FF.plex, fontSize: "1.05rem", fontWeight: 600, color: "var(--forest)", flex: 1, textAlign: "start" }}>{item.q}</span>
                      <ChevronDown size={18} style={{ color: "var(--slate)", flexShrink: 0, transition: "transform 0.22s ease", transform: open === val ? "rotate(180deg)" : "none" }} />
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="acc-content">
                    <p style={{ fontFamily: FF.plex, fontSize: "1rem", lineHeight: lh(lang, 1.7), color: "var(--slate)", padding: "0 var(--space-6) var(--space-6)", margin: 0 }}>{item.a}</p>
                  </Accordion.Content>
                </Accordion.Item>
              );
            })}
          </Accordion.Root>
        </div>
      </div>
    </section>
  );
}

// ── CTA Band ──────────────────────────────────────────────────────────────────

function CTABand({ t, lang }: { t: Str; lang: Lang }) {
  return (
    <section style={{ padding: "var(--space-8) var(--space-8) var(--space-16)" }}>
      <Reveal>
        <div style={{ maxWidth: "1100px", margin: "0 auto", background: "var(--mint-pale)", borderRadius: "32px", padding: "var(--space-12) var(--space-12)", position: "relative", overflow: "hidden", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "var(--space-12)", alignItems: "center" }}>
          <BlobBg dim />
          <div style={{ position: "relative", zIndex: 1 }}>
            <h2 style={{ fontFamily: FF.tajawal, fontSize: lang === "ar" ? "clamp(2.16rem, 4.32vw, 3.24rem)" : "clamp(2rem, 4vw, 3rem)", fontWeight: 600, color: "var(--forest)", letterSpacing: "-0.02em", marginBottom: "var(--space-8)", lineHeight: 1.1 }}>
              {t.cta.h[0]}<AccentWord text={t.cta.h[1]} lang={lang} />{t.cta.h[2]}
            </h2>
            <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap" }}>
              <Button size="lg" variant="primary">{t.cta.cta1}</Button>
              <Button size="lg" variant="secondary">{t.cta.cta2}</Button>
            </div>
          </div>
          {/* Dashboard mockup */}
          <div className="hidden lg:block" style={{ position: "relative", zIndex: 1 }}>
            <div style={{ background: "var(--paper)", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", boxShadow: "0 20px 60px color-mix(in srgb, var(--forest) 12%, transparent)", transform: "rotate(-3deg) translateY(-8px)", overflow: "hidden", width: "240px" }}>
              <div style={{ background: "var(--forest)", padding: "8px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontFamily: FF.tajawal, fontSize: "11px", fontWeight: 600, color: "var(--spring)" }}>صحّتي</span>
                <span style={{ fontFamily: FF.mono, fontSize: "10px", color: "var(--mint)" }}>Dashboard</span>
              </div>
              <div style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: "8px" }}>
                {["Dr. Benali · 10:00", "Lab · 11:30", "Dr. Ouali · 14:00"].map((row, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 8px", borderRadius: "8px", background: i === 0 ? "var(--mint-pale)" : "transparent" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: i === 0 ? "var(--spring)" : "var(--line-strong)", flexShrink: 0 }} />
                    <span style={{ fontFamily: FF.plex, fontSize: "11px", color: "var(--forest)" }}>{row}</span>
                  </div>
                ))}
                <div style={{ marginTop: "4px" }}>
                  <WeeklyBarChart />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// ── Footer ────────────────────────────────────────────────────────────────────

function FooterSection({ t, lang }: { t: Str; lang: Lang }) {
  // Links that actually exist: two on-page anchors + two real routes + two legal routes
  const footLinks = [
    { label: t.nav.howItWorks, href: "#how-it-works" },
    { label: t.nav.forClinics, href: "#for-clinics"  },
    { label: t.nav.signIn,     href: "/login"         },
    { label: t.hero.cta1,      href: "/register"      },
    { label: lang === "ar" ? "الخصوصية" : lang === "fr" ? "Confidentialité" : "Privacy", href: "/legal/privacy" },
    { label: lang === "ar" ? "الشروط"   : lang === "fr" ? "Conditions"       : "Terms",   href: "/legal/terms"   },
  ];

  const footLink: React.CSSProperties = {
    fontFamily: FF.plex, fontSize: "0.85rem", color: "var(--slate)",
    textDecoration: "none", whiteSpace: "nowrap",
  };

  // SVG wordmark: natural proportions per language, no glyph stretching.
  // EN/FR — SEHATY: 6 wide caps in Readex Pro 600 at 150px ≈ 980 units wide.
  //   textLength="980" lengthAdjust="spacing" spans the viewBox via inter-character
  //   spacing only — letterforms are never stretched.
  // AR — صحّتي: connected script, spacing-only textLength has no effect.
  //   Use a narrower viewBox (~480 units) matched to the natural glyph width so
  //   the SVG scales uniformly to fill the container width with meet.
  const isAr = lang === "ar";
  // ViewBox sized to Tajawal 900 natural glyph widths (no textLength drift).
  // EN "SEHATY" at 150px ≈ 560 units; AR "صحتي" at 150px ≈ 460 units.
  // viewBox sized to Tajawal 900 natural glyph widths — no textLength, no stretching.
  // Crop: AR 10% (Arabic descenders need headroom) vs EN/FR 15%.
  // wrapperAR = viewBox-width / visible-height (overflow:hidden clips the rest).
  const svgViewBox  = isAr ? "0 0 460 180" : "0 0 580 180";
  const svgX        = isAr ? "230"          : "290";
  const wrapperAR   = isAr ? "460 / 162"   : "580 / 153"; // AR 90% = 162px, EN/FR 85% = 153px

  return (
    <footer style={{ background: "var(--paper)", borderTop: "1px solid var(--line)" }}>

      {/* Row 1 — start: flat link list · end: question/contact/back */}
      <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "var(--space-8) var(--space-8) var(--space-6)", display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--space-6)" }}>

        {/* Inline link list */}
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-1)", flexWrap: "wrap" }}>
          {footLinks.map(({ label, href }, i) => (
            <React.Fragment key={href}>
              {i > 0 && (
                <span aria-hidden="true" style={{ color: "var(--line-strong)", fontSize: "12px", paddingInline: "2px" }}>·</span>
              )}
              <a href={href} style={footLink}>{label}</a>
            </React.Fragment>
          ))}
        </div>

        {/* Question + contact + back to top */}
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", flexWrap: "wrap" }}>
          <p style={{ fontFamily: FF.tajawal, fontSize: "1.1rem", fontWeight: 600, color: "var(--forest)", margin: 0 }}>
            {t.footer.q[0]}<AccentWord text={t.footer.q[1]} lang={lang} />{t.footer.q[2]}
          </p>
          <Button size="sm">{t.footer.contact}</Button>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            style={{ fontFamily: FF.mono, fontSize: "0.75rem", letterSpacing: "0.08em", color: "var(--slate)", background: "none", border: "none", cursor: "pointer", padding: 0, minHeight: "44px" }}
          >
            {t.footer.back}
          </button>
        </div>
      </div>

      {/* Row 2 — rule + copyright */}
      <div style={{ maxWidth: "1100px", margin: "0 auto", paddingInline: "var(--space-8)", paddingTop: "var(--space-4)", paddingBottom: "var(--space-4)", borderTop: "1px solid var(--line)" }}>
        <p style={{ fontFamily: FF.plex, fontSize: "0.8rem", color: "var(--slate)", margin: 0 }}>{t.footer.copy}</p>
      </div>

      {/* Row 3 — giant wordmark, bottom ~15% cropped */}
      <div aria-hidden="true" style={{ borderTop: "1px solid var(--line)", overflow: "hidden", aspectRatio: wrapperAR }}>
        <svg
          width="100%"
          viewBox={svgViewBox}
          preserveAspectRatio="xMidYMid meet"
          xmlns="http://www.w3.org/2000/svg"
          style={{ display: "block" }}
        >
          <text
            x={svgX}
            y="152"
            textAnchor="middle"
            fontFamily="'Tajawal', sans-serif"
            fontWeight="900"
            fontSize="150"
            letterSpacing={isAr ? "0" : "-6.75"}
            fill="var(--forest)"
          >
            {isAr ? "صحتي" : "SEHATY"}
          </text>
        </svg>
      </div>
    </footer>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function LandingPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const saved = localStorage.getItem("sehaty-theme");
    if (saved === "dark" || saved === "light") return saved as "light" | "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("sehaty-theme", theme);
  }, [theme]);

  const dir = lang === "ar" ? "rtl" : "ltr";
  const t   = STRINGS[lang];

  return (
    <>
      <style>{STYLES}</style>
      <div dir={dir} style={{ background: "var(--paper)", color: "var(--forest)", overflowX: "hidden", transition: "background-color 200ms, color 200ms" }}>
        <NavPill lang={lang} setLang={setLang} t={t} theme={theme} onToggleTheme={() => setTheme(th => th === "light" ? "dark" : "light")} />
        <HeroSection   t={t} lang={lang} />
        <BentoSection  t={t} lang={lang} />
        <HowSection    t={t} lang={lang} />
        <ClinicsSection t={t} lang={lang} />
        <QuotesSection t={t} lang={lang} />
        <FAQSection    t={t} lang={lang} />
        <CTABand       t={t} lang={lang} />
        <FooterSection t={t} lang={lang} />
      </div>
    </>
  );
}
