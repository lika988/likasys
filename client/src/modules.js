/**
 * Regjistri i moduleve — burimi i vetëm i së vërtetës për UI-në.
 * Shto module të reja këtu kur të ndërtohen (sipas docs/LIKAsys-Specification.md).
 */
export const MODULES = [
  {
    id: '01', slug: 'client', name: 'Klientët', component: 'ClientAddForm', icon: 'users', color: 'indigo', status: 'done', path: '/clients',
    desc: 'Shto klientë me kontaktet, biznesin, llojin, tag-et dhe historikun e blerjeve.',
    highlights: [
      'Kontakte me shumë numra + WhatsApp/Viber',
      'Lloji: Individual / Biznes / VIP',
      'Tag-e dhe stafi i caktuar',
      'Printim me historikun e blerjeve',
    ],
  },
  {
    id: '02', slug: 'inventory', name: 'Inventari', component: 'InventoryManager', icon: 'box', color: 'emerald', status: 'done', path: '/inventory',
    desc: 'Produkte dhe kategori në një vend, me lidhje të plotë midis tyre.',
    highlights: [
      'Produkte dhe kategori',
      'Stoku, çmimi i blerjes dhe i shitjes, SKU, barkodi',
      'Garanci, tag-e, furnitorë',
      'Printim me lëvizjet e produktit',
    ],
  },
  {
    id: '03', slug: 'offer', name: 'Ofertat', component: 'OfferBuilder', icon: 'tag', color: 'amber', status: 'done', path: '/offers',
    desc: 'Ndërto oferta për klientët me sasi, çmime dhe totale automatike.',
    highlights: [
      'Numër automatik OFR-0001',
      'Zbritje (%) ose fikse + TVSH',
      'Dërgim, printim dhe bashkëngjitje skedarësh',
      'Konvertim në faturë me një klik',
    ],
  },
  {
    id: '04', slug: 'invoices', name: 'Faturat · POS', component: 'InvoiceWorkspace', icon: 'file', color: 'sky', status: 'done', path: '/invoices',
    desc: 'Faturim i shpejtë: kërkim, karrocë live, pagesa, QR dhe printim.',
    highlights: [
      'Kërkim i shpejtë me barkod dhe stok live',
      'Pagesë e shpejtë, mbajtje dhe vazhdim',
      'Pagesa me këste dhe kthime',
      'Portali QR i klientit + printim A4 / POS',
    ],
  },
  {
    id: '05', slug: 'service', name: 'Shërbimi & Kthimet', component: 'ServiceReturnManager', icon: 'wrench', color: 'rose', status: 'done', path: '/service',
    desc: 'Riparime, garanci dhe kthime produktesh, me përditësim automatik të stokut.',
    highlights: [
      'Rikthim automatik i stokut',
      'Kontroll automatik i garancisë',
      'Pjesët e zëvendësuara zbresin stokun',
      'Historiku sipas IMEI / serialit',
    ],
  },
  {
    id: '06', slug: 'staff', name: 'Stafi', component: 'StaffManager', icon: 'user', color: 'violet', status: 'done', path: '/staff',
    desc: 'Profile stafi, pagesat, shpenzimet e tyre dhe raportet e pagave.',
    highlights: [
      'Historiku i punës së stafit',
      'Gjurmimi i pagesave (për punë, ditë ose muaj)',
      'Shpenzimet e lidhura me stafin',
      'Profili QR dhe printim',
    ],
  },
  {
    id: '07', slug: 'expenses', name: 'Shpenzimet', component: 'ExpenseTracker', icon: 'wallet', color: 'orange', status: 'done', path: '/expenses',
    desc: 'Të gjitha shpenzimet në një vend, me përmbledhje dhe grafikë.',
    highlights: [
      'Përmbledhje sipas muajit dhe kategorisë',
      'Grafiku i shpenzimeve',
      'Regjistrim automatik i blerjeve të stokut',
      'Printim dhe filtra',
    ],
  },
  {
    id: '08', slug: 'calendar', name: 'Kalendari', component: 'CalendarNotifier', icon: 'calendar', color: 'cyan', status: 'done', path: '/calendar',
    desc: 'Afate, punë dhe kujtesa me njoftime brenda aplikacionit.',
    highlights: [
      'Pamje mujore me ngjyra',
      'Ngjarje dhe kujtesa',
      'Njoftime në kryefaqe',
    ],
  },
  {
    id: '09', slug: 'settings', name: 'Cilësimet', component: 'SystemSettingsPanel', icon: 'sliders', color: 'slate', status: 'done', path: '/settings',
    desc: 'Biznesi, përdoruesit, modulet dhe përditësimet e sistemit.',
    highlights: [
      'Profili i biznesit dhe logoja',
      'Përdoruesit dhe rolet',
      'Aktivizimi i moduleve',
      'Përditësimet e programit',
    ],
  },
];

export const STATUS_LABELS = {
  planned: 'Së shpejti',
  done: 'Gati',
};

/** Klasat e ngjyrave për ikonat e moduleve (statike → siguri për Tailwind). */
export const MODULE_COLORS = {
  indigo: 'bg-indigo-50 text-indigo-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  sky: 'bg-sky-50 text-sky-600',
  rose: 'bg-rose-50 text-rose-600',
  violet: 'bg-violet-50 text-violet-600',
  orange: 'bg-orange-50 text-orange-600',
  cyan: 'bg-cyan-50 text-cyan-600',
  slate: 'bg-slate-100 text-slate-600',
};
