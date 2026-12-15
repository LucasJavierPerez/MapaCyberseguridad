import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CiaTag, Confirmation, Tier } from '../types/incidents';

export type Lang = 'es' | 'en';

const STORAGE_KEY = 'mapa-cyber-lang';

export const SECTOR_EN: Record<string, string> = {
  Gobierno: 'Government',
  Salud: 'Healthcare',
  Finanzas: 'Finance',
  'Energía / Utilities': 'Energy / Utilities',
  Transporte: 'Transport',
  'Tecnología / Telecom': 'Tech / Telecom',
  Educación: 'Education',
  'Retail / Consumo': 'Retail / Consumer',
  Industria: 'Manufacturing',
  'Medios / Cultura': 'Media / Culture',
  'Legal / Servicios': 'Legal / Services',
  Otros: 'Other',
};

export const VECTOR_EN: Record<string, string> = {
  Ransomware: 'Ransomware',
  'Filtración de datos': 'Data breach',
  'Acceso no autorizado': 'Unauthorized access',
  'Cadena de suministro': 'Supply chain',
  DDoS: 'DDoS',
  'Phishing / Fraude': 'Phishing / Fraud',
  'Malware / Wiper': 'Malware / Wiper',
  Defacement: 'Defacement',
  'OT / Ciber-físico': 'OT / Cyber-physical',
  'Incidente genérico': 'Generic incident',
};

export const CIA_EN: Record<CiaTag, string> = {
  Confidencialidad: 'Confidentiality',
  Integridad: 'Integrity',
  Disponibilidad: 'Availability',
  'OT/Físico': 'OT/Physical',
};

export const CLUSTER_EN: Record<string, { name: string; description: string }> = {
  'ar-program-consultores-2026-10': {
    name: 'Program Consultores S.A. (Argentine Municipalities)',
    description:
      'A ransomware attack on shared IT provider Program Consultores S.A. took administrative and billing systems offline across dozens of Argentine municipalities.',
  },
  'jp-marketing-provider-2026-11': {
    name: 'Shared Marketing Provider (Japan)',
    description:
      'A breach at a single marketing provider exposed over 56 million customer records across major Japanese brands and banks (DHC, JINS, Shimamura, MUFG, Francfranc).',
  },
  'eu-refrigeration-ot-2026-11': {
    name: 'Cyber-Physical Refrigeration Campaign (Europe)',
    description:
      'Remote manipulation of industrial refrigeration systems at supermarkets and butcher shops across Belgium, Switzerland, and Slovenia (with temperatures pushed up to 100 °C).',
  },
};

export const REGION_LABELS: Record<Lang, Record<string, string>> = {
  es: {
    global: 'Global',
    latam: 'LatAm / AR',
    usa: 'EE. UU.',
    europe: 'Europa',
    apac: 'Asia-Pacífico',
  },
  en: {
    global: 'Global',
    latam: 'LatAm / AR',
    usa: 'USA',
    europe: 'Europe',
    apac: 'Asia-Pacific',
  },
};

export const TIER_TEXT: Record<Lang, Record<Tier, { label: string; badge: string; range: string }>> = {
  es: {
    1: { label: 'Crítico', badge: 'Tier 1 · Crítico', range: '7 o más puntos' },
    2: { label: 'Alto', badge: 'Tier 2 · Alto', range: '4 a 6 puntos' },
    3: { label: 'Medio', badge: 'Tier 3 · Medio', range: '2 a 3 puntos' },
    4: { label: 'Bajo', badge: 'Tier 4 · Bajo', range: '1 punto o menos' },
  },
  en: {
    1: { label: 'Critical', badge: 'Tier 1 · Critical', range: '7+ points' },
    2: { label: 'High', badge: 'Tier 2 · High', range: '4 to 6 points' },
    3: { label: 'Medium', badge: 'Tier 3 · Medium', range: '2 to 3 points' },
    4: { label: 'Low', badge: 'Tier 4 · Low', range: '1 point or less' },
  },
};

export const CONFIRMATION_TEXT: Record<Lang, Record<Confirmation, string>> = {
  es: {
    confirmed: 'Confirmado',
    investigating: 'En investigación',
    precautionary: 'Preventivo',
  },
  en: {
    confirmed: 'Confirmed',
    investigating: 'Investigating',
    precautionary: 'Precautionary',
  },
};

export function translateSector(sector: string, lang: Lang): string {
  return lang === 'en' ? (SECTOR_EN[sector] ?? sector) : sector;
}

export function translateVector(vector: string, lang: Lang): string {
  return lang === 'en' ? (VECTOR_EN[vector] ?? vector) : vector;
}

export function translateCia(tag: string, lang: Lang): string {
  return lang === 'en' ? (CIA_EN[tag as CiaTag] ?? tag) : tag;
}

export function translateCluster(id: string, fallbackName: string, fallbackDesc: string, lang: Lang): { name: string; description: string } {
  if (lang === 'en' && CLUSTER_EN[id]) return CLUSTER_EN[id];
  return { name: fallbackName, description: fallbackDesc };
}

export const STRINGS = {
  es: {
    pageTitle: 'MapaCyberseguridad · Incidentes 2026',
    brandSubtitle: 'Incidentes globales · 2026',
    searchPlaceholder: 'Buscar organización, país o sector…',
    searchAria: 'Buscar incidentes',
    clearSearchAria: 'Limpiar búsqueda',
    searchEmpty: 'Sin resultados con los filtros actuales',
    spotlightBtn: 'Casos insignia',
    methodologyBtn: 'Metodología',
    counterIncidents: 'Incidentes',
    counterCountries: 'Países',
    counterCritical: 'Críticos T1',
    counterCollapsed: 'Cascadas agrupadas',
    langSwitchAria: 'Cambiar idioma a inglés',

    dockAria: 'Controles del mapa',
    tierGroupAria: 'Filtrar por Tier',
    tierLabel: 'Tier',
    cascadesGroupAria: 'Cascadas',
    cascadesLabel: 'Cascadas',
    onlyCascades: 'Solo cascadas',
    collapseCascades: 'Agrupar cascadas',
    collapseCascadesTitle: 'Muestra solo el origen de cada cascada y oculta sus víctimas',
    pauseSpin: 'Pausar giro',
    resumeSpin: 'Reanudar giro',
    ciaGroupAria: 'Tríada CIA',
    ciaLabel: 'CIA',
    ciaAll: 'Todas',
    cameraGroupAria: 'Vuelo de cámara',
    cameraLabel: 'Cámara',

    globeAria: 'Globo 3D interactivo con incidentes de ciberseguridad',
    webglErrorTitle: 'No se pudo iniciar el globo 3D.',
    webglErrorBody: 'Tu navegador o dispositivo no tiene WebGL disponible. Probá con otro navegador o activá la aceleración por hardware.',
    webglUnavailable: 'WebGL no disponible',
    tooltipNearby: (n: number) => `+${n} ${n === 1 ? 'incidente' : 'incidentes'} en esta zona · clic para elegir`,

    zoneKicker: 'Zona concentrada',
    zoneSubtitle: (n: number) => `${n} incidentes cercanos · ordenados por criticidad`,
    zoneCloseAria: 'Cerrar selector de zona',
    zoneFilterAria: 'Filtrar zona por Tier',
    zoneAll: 'Todos',
    zoneZoomBtn: '+ Acercar',
    zoneZoomTitle: 'Acercar la cámara para separar los nodos en el globo',
    zoneSearchPlaceholder: 'Filtrar en esta zona...',
    zoneSearchAria: 'Filtrar incidentes en esta zona',
    zoneEmpty: 'Ningún incidente coincide con ese filtro.',
    zoneSelectedFallback: 'Zona seleccionada',

    drawerBackToZone: (n: number) => `← Volver a la zona (${n} incidentes)`,
    drawerCloseAria: 'Cerrar detalle',
    drawerDetailAria: (org: string) => `Detalle de ${org}`,
    tagSector: 'Sector',
    tagVectors: 'Vectores',
    tagCia: 'Tríada CIA',
    metricRecords: 'Registros expuestos',
    metricLoss: 'Pérdida estimada',
    metricDowntimeValue: 'Caída operativa',
    metricDowntimeLabel: 'Servicios interrumpidos',
    cascadeAria: 'Efecto dominó',
    cascadeHeading: (isRoot: boolean) => `Efecto dominó · ${isRoot ? 'origen de la cascada' : 'víctima de la cascada'}`,
    cascadeFallbackName: 'Cascada por proveedor compartido',
    cascadeAffectedSuffix: 'organizaciones afectadas',
    cascadeOriginBadge: 'Origen',
    sourcesHeading: 'Fuentes',
    nextCriticalBtn: 'Siguiente crítico →',

    spotlightAria: 'Casos insignia',
    spotlightTitle: 'Casos insignia',
    spotlightSubtitle: (n: number) => `${n} incidentes que explican el panorama de 2026`,
    spotlightCloseAria: 'Cerrar casos insignia',
    spotlightCascadeTag: 'Cascada',

    loadErrorTitle: 'No se pudieron cargar los datos',
    retryBtn: 'Reintentar',
    loadingText: 'Cargando incidentes de ciberseguridad…',

    methodologyTitle: 'Metodología',
    methodologySubtitle: 'Cómo se clasifican y se muestran los incidentes',
    methodologyCloseAria: 'Cerrar metodología',
    methodologySourceHeading: 'Fuente y alcance',
    methodologySourceP1: (total: string, countries: string) =>
      `Los ${total} incidentes de ${countries} países provienen de la cronología pública de `,
    methodologySourceP2: (date: string) =>
      ` (generado el ${date}). Las coordenadas son aproximadas: se ubican por localidad, región o país y no representan la dirección exacta de la víctima. El Tier es una heurística automática pensada para priorizar la lectura, no una evaluación oficial de severidad.`,
    methodologyTiersHeading: 'Los 4 Tiers',
    methodologyIncidentsSuffix: 'incidentes',
    methodologyGlobeLegend:
      'En el globo: T1 = columna alta con anillo pulsante, T2 = columna media, T3 = nodo compacto, T4 = micropunto tenue para no ensuciar el mapa.',
    methodologyScoringHeading: 'Criterios de puntuación',
    methodologyScoringIntroA: 'El puntaje suma ',
    methodologyScoringIntroBold1: 'sector crítico + escala + paro operativo + cascada',
    methodologyScoringIntroB: ' y resta ',
    methodologyScoringIntroBold2: 'atenuantes',
    methodologyScoringIntroC: '. Con ese total se asigna el Tier.',
    methodologyBiasHeading: 'Sesgo de cobertura reciente',
    methodologyBiasP1: 'El ',
    methodologyBiasP2: (recent: string, total: string) =>
      ` de los incidentes (${recent} de ${total}) corresponde a octubre, noviembre y diciembre. No significa que los ataques hayan crecido en esa proporción: la fuente documenta con mucho más detalle lo reciente, y los meses anteriores están subrepresentados. `,
    methodologyBiasBold: 'No leas este mapa como una tendencia temporal',
    methodologyBiasP3: ', sino como una foto de lo mejor documentado.',
    methodologyCascadeHeading: 'Por qué existe "Agrupar cascadas"',
    methodologyCascadeP1A: 'Un solo evento puede generar decenas de entradas. Por ejemplo, un ransomware sobre el proveedor compartido ',
    methodologyCascadeP1B:
      ' dejó fuera de línea a municipios de toda Argentina y aparece como decenas de incidentes separados, lo que infla el conteo del país.',
    methodologyCascadeP2A: 'Al activar ',
    methodologyCascadeP2Bold: 'Agrupar cascadas',
    methodologyCascadeP2B:
      ' se conserva únicamente el incidente de origen de cada cascada y se ocultan sus víctimas; el contador superior indica cuántas quedaron agrupadas. Los arcos animados siguen mostrando hacia dónde se propagó el efecto dominó.',
    methodologyPoints: [
      {
        group: 'Sector crítico',
        items: [
          ['Salud (hospitales, clínicas)', '+3'],
          ['Energía, agua y servicios públicos', '+3'],
          ['Transporte crítico (aeropuertos, trenes, puertos)', '+2'],
          ['Sector financiero', '+2'],
          ['Gobierno nacional, justicia, defensa', '+2'],
          ['Sector público local, municipios, universidades', '+1'],
        ] as ReadonlyArray<[string, string]>,
      },
      {
        group: 'Escala e impacto',
        items: [
          ['Escala masiva (≥ 1 M de registros, ≥ €10 M o "millones")', '+4'],
          ['Escala alta (≥ 50 K registros o "decenas de miles")', '+2'],
          ['Paro operativo (sistemas caídos, servicios suspendidos)', '+2'],
          ['Ransomware o extorsión', '+2'],
          ['Datos sensibles (salud, pasaportes, cuentas, biometría)', '+2'],
        ] as ReadonlyArray<[string, string]>,
      },
      {
        group: 'Efecto cascada',
        items: [['Proveedor o tercero compartido con múltiples víctimas', '+2']] as ReadonlyArray<[string, string]>,
      },
      {
        group: 'Atenuantes',
        items: [
          ['Solo defacement (contenido no autorizado en un sitio web)', '−3'],
          ['Impacto limitado o preventivo ("sin evidencia", "breve")', '−2'],
          ['No confirmado ("presunto", "alegado") con puntaje bajo', '−1'],
        ] as ReadonlyArray<[string, string]>,
      },
    ],
  },
  en: {
    pageTitle: 'CyberSecurity Map · 2026 Incidents',
    brandSubtitle: 'Global incidents · 2026',
    searchPlaceholder: 'Search organization, country, or sector…',
    searchAria: 'Search incidents',
    clearSearchAria: 'Clear search',
    searchEmpty: 'No matches for the current filters',
    spotlightBtn: 'Featured cases',
    methodologyBtn: 'Methodology',
    counterIncidents: 'Incidents',
    counterCountries: 'Countries',
    counterCritical: 'Critical T1',
    counterCollapsed: 'Grouped cascades',
    langSwitchAria: 'Switch language to Spanish',

    dockAria: 'Map controls',
    tierGroupAria: 'Filter by Tier',
    tierLabel: 'Tier',
    cascadesGroupAria: 'Cascades',
    cascadesLabel: 'Cascades',
    onlyCascades: 'Cascades only',
    collapseCascades: 'Group cascades',
    collapseCascadesTitle: 'Shows only the origin of each cascade and hides its victims',
    pauseSpin: 'Pause spin',
    resumeSpin: 'Resume spin',
    ciaGroupAria: 'CIA Triad',
    ciaLabel: 'CIA',
    ciaAll: 'All',
    cameraGroupAria: 'Camera presets',
    cameraLabel: 'Camera',

    globeAria: 'Interactive 3D globe of cybersecurity incidents',
    webglErrorTitle: 'Could not initialize the 3D globe.',
    webglErrorBody: 'Your browser or device does not have WebGL available. Try another browser or enable hardware acceleration.',
    webglUnavailable: 'WebGL unavailable',
    tooltipNearby: (n: number) => `+${n} more ${n === 1 ? 'incident' : 'incidents'} in this area · click to choose`,

    zoneKicker: 'Dense area',
    zoneSubtitle: (n: number) => `${n} nearby incidents · sorted by severity`,
    zoneCloseAria: 'Close area selector',
    zoneFilterAria: 'Filter area by Tier',
    zoneAll: 'All',
    zoneZoomBtn: '+ Zoom in',
    zoneZoomTitle: 'Zoom in closer to spread nodes apart on the globe',
    zoneSearchPlaceholder: 'Filter in this area...',
    zoneSearchAria: 'Filter incidents in this area',
    zoneEmpty: 'No incidents match this filter.',
    zoneSelectedFallback: 'Selected area',

    drawerBackToZone: (n: number) => `← Back to area (${n} incidents)`,
    drawerCloseAria: 'Close details',
    drawerDetailAria: (org: string) => `Details for ${org}`,
    tagSector: 'Sector',
    tagVectors: 'Vectors',
    tagCia: 'CIA Triad',
    metricRecords: 'Records exposed',
    metricLoss: 'Estimated loss',
    metricDowntimeValue: 'Operational outage',
    metricDowntimeLabel: 'Services disrupted',
    cascadeAria: 'Domino effect',
    cascadeHeading: (isRoot: boolean) => `Domino effect · ${isRoot ? 'cascade origin' : 'cascade victim'}`,
    cascadeFallbackName: 'Shared-provider cascade',
    cascadeAffectedSuffix: 'affected organizations',
    cascadeOriginBadge: 'Origin',
    sourcesHeading: 'Sources',
    nextCriticalBtn: 'Next critical →',

    spotlightAria: 'Featured cases',
    spotlightTitle: 'Featured cases',
    spotlightSubtitle: (n: number) => `${n} incidents that define the 2026 threat landscape`,
    spotlightCloseAria: 'Close featured cases',
    spotlightCascadeTag: 'Cascade',

    loadErrorTitle: 'Could not load incident data',
    retryBtn: 'Retry',
    loadingText: 'Loading cybersecurity incidents…',

    methodologyTitle: 'Methodology',
    methodologySubtitle: 'How incidents are classified and displayed',
    methodologyCloseAria: 'Close methodology',
    methodologySourceHeading: 'Source & scope',
    methodologySourceP1: (total: string, countries: string) =>
      `The ${total} incidents across ${countries} countries come from the public timeline at `,
    methodologySourceP2: (date: string) =>
      ` (generated on ${date}). Coordinates are approximate—placed by city, region, or country rather than exact victim addresses. The Tier is an automated heuristic meant to prioritize reading, not an official severity rating.`,
    methodologyTiersHeading: 'The 4 Tiers',
    methodologyIncidentsSuffix: 'incidents',
    methodologyGlobeLegend:
      'On the globe: T1 = tall column with pulsing ring, T2 = medium column, T3 = compact node, T4 = faint micro-dot to keep noise low.',
    methodologyScoringHeading: 'Scoring criteria',
    methodologyScoringIntroA: 'The score adds ',
    methodologyScoringIntroBold1: 'critical sector + scale + operational outage + cascade',
    methodologyScoringIntroB: ' and subtracts ',
    methodologyScoringIntroBold2: 'mitigators',
    methodologyScoringIntroC: '. That total determines the Tier.',
    methodologyBiasHeading: 'Recent coverage bias',
    methodologyBiasP1: '',
    methodologyBiasP2: (recent: string, total: string) =>
      ` of incidents (${recent} of ${total}) fall in October, November, and December. This does not mean attacks surged at that rate: the source documents recent months in far greater detail, while earlier months are underrepresented. `,
    methodologyBiasBold: 'Do not read this map as a time-series trend',
    methodologyBiasP3: ', but as a snapshot of the best-documented incidents.',
    methodologyCascadeHeading: 'Why "Group cascades" exists',
    methodologyCascadeP1A: 'A single event can generate dozens of entries. For example, ransomware on shared IT provider ',
    methodologyCascadeP1B:
      ' took municipalities offline across Argentina and shows up as dozens of separate records, inflating the country total.',
    methodologyCascadeP2A: 'Enabling ',
    methodologyCascadeP2Bold: 'Group cascades',
    methodologyCascadeP2B:
      ' keeps only the root incident of each cascade and hides its victims; the top counter shows how many were collapsed. Animated arcs still show how the domino effect spread.',
    methodologyPoints: [
      {
        group: 'Critical sector',
        items: [
          ['Healthcare (hospitals, clinics)', '+3'],
          ['Energy, water, and public utilities', '+3'],
          ['Critical transport (airports, rail, ports)', '+2'],
          ['Financial sector', '+2'],
          ['National government, justice, defense', '+2'],
          ['Local public sector, municipalities, universities', '+1'],
        ] as ReadonlyArray<[string, string]>,
      },
      {
        group: 'Scale & impact',
        items: [
          ['Massive scale (≥ 1M records, ≥ €10M, or "millions")', '+4'],
          ['High scale (≥ 50K records or "tens of thousands")', '+2'],
          ['Operational outage (systems offline, services suspended)', '+2'],
          ['Ransomware or extortion', '+2'],
          ['Sensitive data (medical, passports, accounts, biometrics)', '+2'],
        ] as ReadonlyArray<[string, string]>,
      },
      {
        group: 'Cascade effect',
        items: [['Shared vendor or third party with multiple victims', '+2']] as ReadonlyArray<[string, string]>,
      },
      {
        group: 'Mitigators',
        items: [
          ['Defacement only (unauthorized website content)', '−3'],
          ['Limited or precautionary impact ("no evidence", "brief")', '−2'],
          ['Unconfirmed ("alleged", "suspected") with low score', '−1'],
        ] as ReadonlyArray<[string, string]>,
      },
    ],
  },
} as const;

export type Strings = (typeof STRINGS)[Lang];

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: Strings;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'es',
  setLang: () => undefined,
  toggleLang: () => undefined,
  t: STRINGS.es,
});

function readInitialLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'es') return saved;
  } catch {
    // Ignore storage access errors.
  }
  return 'es';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'es' ? 'en' : 'es');
  }, [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = STRINGS[lang].pageTitle;
  }, [lang]);

  const value = useMemo<I18nContextValue>(
    () => ({ lang, setLang, toggleLang, t: STRINGS[lang] }),
    [lang, setLang, toggleLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
