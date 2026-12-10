/**
 * Sanity schema for the JPrunier site, generated from the baked content
 * (src/data/content.json) so every text on the site has a field, in French
 * and English, without hand-writing hundreds of field definitions.
 */
import contentEn from '../src/data/content.json'
import { uiStrings } from '../src/data/ui-strings.js'
import { PAGE_DOCS, UI_DOC, MENU_ENTRIES, augment, getPath, kindOf, localeTypeFor, withoutKeys, HIDDEN_KEYS } from '../src/cms/model.js'
import { Eye, EyeOff } from 'lucide-react'
import { legacyTypes } from './legacyTypes.js'

/* French labels for the JSON keys. Unknown keys are humanized. */
const LABELS = {
  title: 'Titre', subtitle: 'Sous-titre', description: 'Description',
  long_description: 'Description longue', button: 'Texte du bouton', button_text: 'Texte du bouton',
  items: 'Éléments', name: 'Nom', caption: 'Légende', alt: 'Texte alternatif (accessibilité)',
  intro: 'Introduction', intro_left: 'Introduction (colonne gauche)', intro_right: 'Introduction (colonne droite)',
  tagline: 'Slogan', details: 'Détails', capabilities: 'Capacités', domains: 'Domaines',
  page_title: 'Titre de la page', bullets_left: 'Liste (colonne gauche)', bullets_right: 'Liste (colonne droite)',
  services_intro: 'Introduction des services', gateway: 'Bloc passerelle', tech_partners: 'Logos des partenaires technologiques',
  connecting_items: 'Blocs « Connecter »', expertise_items: 'Blocs d’expertise', discover_cta: 'Bloc « Découvrir »',
  cta_section: 'Appel à l’action (bas de page)', main_services: 'Les services', crestron_section: 'Section Crestron',
  expertise: 'Expertise', categories: 'Catégories', certifications_section: 'Certifications', badges: 'Badges',
  offices: 'Bureaux', montreal: 'Bureau de Montréal', paris: 'Bureau de Paris', social: 'Réseaux sociaux et courriel',
  address: 'Adresse', city: 'Ville', country: 'Pays', phone: 'Téléphone', email: 'Courriel', founded: 'Année de fondation',
  logo: 'Logo', src: 'Image', file_url: 'Fichier (PDF)', brochure_download: 'Brochure à télécharger',
  interfaces_gallery: 'Galerie d’interfaces', show_csp_logo: 'Afficher le logo Crestron CSP', technologies: 'Technologies',
  issuer: 'Émetteur', backgroundImage: 'Image de fond', image_url: 'Image de la bannière du service',
  mission: 'Mission', vision: 'Vision', values: 'Valeurs', linkedin: 'LinkedIn', github: 'GitHub', partners: 'Partenaires',
  company: 'Entreprise',
  sections: 'Ordre des sections (glisser pour déplacer)', visible: 'Afficher cette section',
  seo: 'Google', home: 'Accueil', news: 'Nouvelles', contact: 'Contact',
}
const humanize = (k) => LABELS[k] || k.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

const PREVIEW_KEYS = ['title', 'name', 'caption', 'alt', 'page_title', 'author']

/** Merge the shapes of all array items so every key gets a field. */
function mergedItemShape(items) {
  const shape = {}
  for (const it of items) {
    if (!it || typeof it !== 'object') continue
    for (const [k, v] of Object.entries(it)) {
      if (shape[k] === undefined || (typeof v === 'object' && v !== null)) shape[k] = v
    }
  }
  return shape
}

/** "Ordre des sections": drag to reorder, switch to show or hide. */
function sectionsField(base) {
  return {
    ...base,
    type: 'array',
    description: 'Glisse une section (poignée à gauche) pour changer sa place sur la page. Clique dessus et décoche « Afficher » pour la masquer.',
    options: { disableActions: ['add', 'duplicate', 'remove', 'addBefore', 'addAfter', 'copy'] },
    of: [
      {
        type: 'object',
        name: 'item',
        title: 'Section',
        fields: [
          { name: 'id', title: 'Identifiant', type: 'string', hidden: true },
          { name: 'name', title: 'Nom de la section', type: 'localeString', readOnly: true },
          { name: 'visible', title: 'Afficher cette section', type: 'boolean', initialValue: true },
        ],
        preview: {
          select: { t: 'name.fr', visible: 'visible' },
          prepare: ({ t, visible }) => ({
            title: t || '(section)',
            subtitle: visible === false ? 'Masquée' : 'Affichée',
            media: visible === false ? EyeOff : Eye,
          }),
        },
      },
    ],
  }
}

function fieldFor(key, value, depth = 0) {
  const base = { name: key, title: humanize(key), ...(HIDDEN_KEYS.has(key) ? { hidden: true } : {}) }
  const kind = kindOf(key, value)
  switch (kind) {
    case 'object':
      return {
        ...base,
        type: 'object',
        options: { collapsible: true, collapsed: depth > 0 },
        fields: Object.entries(value).map(([k, v]) => fieldFor(k, v, depth + 1)),
      }
    case 'array': {
      const first = value.find((v) => v !== undefined)
      if (first === undefined || typeof first !== 'object') {
        const strKind = kindOf(key, typeof first === 'string' ? first : '')
        return { ...base, type: 'array', of: [{ type: strKind === 'plain' ? 'string' : localeTypeFor(key) }] }
      }
      const shape = mergedItemShape(value)
      const previewKey = PREVIEW_KEYS.find((k) => k in shape)
      const previewKind = previewKey ? kindOf(previewKey, shape[previewKey]) : null
      if (key === 'sections') return sectionsField(base)
      return {
        ...base,
        type: 'array',
        of: [
          {
            type: 'object',
            name: 'item',
            title: 'Élément',
            fields: Object.entries(shape).map(([k, v]) => fieldFor(k, v, depth + 1)),
            preview: previewKey
              ? {
                  select: { t: previewKind === 'locale' ? `${previewKey}.fr` : previewKey },
                  prepare: ({ t }) => ({ title: t || '(sans titre)' }),
                }
              : undefined,
          },
        ],
      }
    }
    case 'image':
      return { ...base, type: 'mediaImage' }
    case 'file':
      return { ...base, type: 'mediaFile' }
    case 'number':
      return { ...base, type: 'number' }
    case 'boolean':
      return { ...base, type: 'boolean' }
    case 'plain':
      return { ...base, type: 'string' }
    default:
      return { ...base, type: localeTypeFor(key) }
  }
}

const localeString = {
  name: 'localeString',
  title: 'Texte',
  type: 'object',
  options: { columns: 2 },
  fields: [
    { name: 'fr', title: 'Français', type: 'string' },
    { name: 'en', title: 'English', type: 'string' },
  ],
}
const localeText = {
  name: 'localeText',
  title: 'Texte',
  type: 'object',
  options: { columns: 2 },
  fields: [
    { name: 'fr', title: 'Français', type: 'text', rows: 4 },
    { name: 'en', title: 'English', type: 'text', rows: 4 },
  ],
}
const mediaImage = {
  name: 'mediaImage',
  title: 'Image',
  type: 'object',
  fields: [
    {
      name: 'upload',
      title: 'Nouvelle image',
      description: 'Glisse une image ici pour remplacer l’image actuelle. Supprime-la pour revenir à l’image d’origine.',
      type: 'image',
      options: { hotspot: true },
    },
    {
      name: 'path',
      title: 'Image actuelle (chemin)',
      description: 'Utilisée tant qu’aucune nouvelle image n’est téléversée.',
      type: 'string',
      readOnly: true,
    },
  ],
  preview: { select: { media: 'upload', path: 'path' }, prepare: ({ media, path }) => ({ title: path || 'Image', media }) },
}
const mediaFile = {
  name: 'mediaFile',
  title: 'Fichier',
  type: 'object',
  fields: [
    { name: 'upload', title: 'Nouveau fichier PDF', type: 'file', options: { accept: 'application/pdf' } },
    { name: 'url', title: 'Lien du fichier', description: 'Utilisé tant qu’aucun PDF n’est téléversé.', type: 'url' },
  ],
}

const content = augment(contentEn)

const pageTypes = PAGE_DOCS.map((doc) => ({
  name: doc.id,
  title: doc.title,
  type: 'document',
  ...(doc.groups
    ? { groups: doc.groups.map((g, i) => ({ ...g, ...(i === 0 ? { default: true } : {}) })) }
    : {}),
  fields: [
    ...doc.fields.map((f) => {
      const field = fieldFor(f.path[f.path.length - 1], withoutKeys(getPath(content, f.path), f.omit))
      return {
        ...field,
        name: f.name,
        title: f.title,
        ...(f.group ? { group: f.group } : {}),
        ...(field.type === 'object' ? { options: { ...field.options, collapsible: false } } : {}),
      }
    }),
    // Shape of the first editor version, kept hidden until migrated
    ...(doc.legacyFields || []).map((lf) => ({ name: lf.name, type: 'object', hidden: true, fields: [{ name: 'x', type: 'string' }], options: {} })),
  ],
  preview: { prepare: () => ({ title: doc.title }) },
}))

const UI_GROUP_LABELS = {
  nav: 'Menu du haut', home: 'Accueil', about: 'À propos', contact: 'Contact', news: 'Nouvelles',
  services: 'Services', footer: 'Pied de page',
}
const uiGroups = {}
for (const fullKey of Object.keys(uiStrings.en)) {
  const [group, ...rest] = fullKey.split('.')
  ;(uiGroups[group] = uiGroups[group] || []).push({ field: rest.join('_'), en: uiStrings.en[fullKey] })
}
const uiType = {
  name: UI_DOC.id,
  title: UI_DOC.title,
  type: 'document',
  groups: Object.keys(uiGroups).map((group, i) => ({ name: group, title: UI_GROUP_LABELS[group] || group, ...(i === 0 ? { default: true } : {}) })),
  fields: [
    ...Object.entries(uiGroups).map(([group, entries]) => ({
      name: group,
      title: UI_GROUP_LABELS[group] || group,
      group,
      type: 'object',
      fields: entries.map(({ field, en }) => ({
        name: field,
        title: en.length > 60 ? `${en.slice(0, 57)}…` : en,
        type: en.length > 90 ? 'localeText' : 'localeString',
      })),
    })),
    {
      name: 'menu',
      title: 'Ordre du menu',
      description: 'Glisse une entrée pour changer sa place dans le menu du haut. Clique dessus pour la masquer.',
      group: 'nav',
      type: 'array',
      options: { disableActions: ['add', 'duplicate', 'remove', 'addBefore', 'addAfter', 'copy'] },
      of: [
        {
          type: 'object',
          name: 'menuItem',
          title: 'Entrée du menu',
          fields: [
            { name: 'id', title: 'Identifiant', type: 'string', hidden: true },
            { name: 'visible', title: 'Afficher dans le menu', type: 'boolean', initialValue: true },
          ],
          preview: {
            select: { id: 'id', visible: 'visible' },
            prepare: ({ id, visible }) => ({
              title: MENU_ENTRIES.find((e) => e.id === id)?.title || id,
              subtitle: visible === false ? 'Masquée' : 'Affichée',
              media: visible === false ? EyeOff : Eye,
            }),
          },
        },
      ],
    },
  ],
  preview: { prepare: () => ({ title: UI_DOC.title }) },
}

export const schemaTypes = [localeString, localeText, mediaImage, mediaFile, ...pageTypes, uiType, ...legacyTypes]
export const singletonTypes = new Set([...PAGE_DOCS.map((d) => d.id), UI_DOC.id])
