import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { frFRLocale } from '@sanity/locale-fr-fr'
import {
  Briefcase as CaseIcon,
  Eye as EyeIcon,
  Home as HomeIcon,
  LayoutDashboard as DashboardIcon,
  Mail as EnvelopeIcon,
  Newspaper as NewsIcon,
  Pencil as EditIcon,
  Type as TextIcon,
} from 'lucide-react'

import { PROJECT_ID, DATASET, PAGE_DOCS, UI_DOC } from '../src/cms/model.js'
import { schemaTypes, singletonTypes } from './schema.js'
import { legacyTypeNames } from './legacyTypes.js'
import { Dashboard } from './Dashboard.jsx'
import { makePagePreview } from './PagePreview.jsx'
import { JPIcon } from './Brand.jsx'
import { theme } from './theme.js'

const ICONS = { pageAccueil: HomeIcon, pageServices: CaseIcon, pageContact: EnvelopeIcon, pageNouvelles: NewsIcon }
const SINGLETON_ACTIONS = new Set(['publish', 'discardChanges', 'restore'])
const HIDDEN_TOOLS = new Set(['releases', 'tasks', 'schedules', 'scheduled-publishing'])

const singleton = (S, doc, icon) =>
  S.listItem()
    .title(doc.title)
    .id(doc.id)
    .icon(icon)
    .child(
      S.document()
        .schemaType(doc.id)
        .documentId(doc.id)
        .title(doc.title)
        .views([
          S.view.form().title('Modifier').icon(EditIcon),
          S.view.component(makePagePreview(doc.url)).title('Voir la page').icon(EyeIcon),
        ]),
    )

export function createConfig(basePath = '/') {
  return defineConfig({
    name: 'jprunier',
    title: 'JPrunier',
    subtitle: 'Éditeur du site',
    icon: JPIcon,
    theme,
    projectId: PROJECT_ID,
    dataset: DATASET,
    basePath,
    plugins: [
      structureTool({
        name: 'contenu',
        title: 'Contenu',
        icon: EditIcon,
        structure: (S) =>
          S.list()
            .title('Pages du site')
            .items([
              ...PAGE_DOCS.map((d) => singleton(S, d, ICONS[d.id])),
              S.divider(),
              singleton(S, UI_DOC, TextIcon),
            ]),
      }),
      frFRLocale(),
    ],
    // Dashboard first: it is the screen shown after login
    tools: (prev) => [
      { name: 'accueil', title: 'Accueil', icon: DashboardIcon, component: Dashboard },
      ...prev.filter((t) => !HIDDEN_TOOLS.has(t.name)),
    ],
    // Team or paid-plan features that only add noise for a one-person site
    releases: { enabled: false },
    tasks: { enabled: false },
    scheduledDrafts: { enabled: false },
    announcements: { enabled: false },
    schema: {
      types: schemaTypes,
      // No "create new" for pages (one document per page) nor for the old types
      templates: (templates) =>
        templates.filter(({ schemaType }) => !singletonTypes.has(schemaType) && !legacyTypeNames.has(schemaType)),
    },
    document: {
      actions: (input, context) =>
        singletonTypes.has(context.schemaType) ? input.filter(({ action }) => action && SINGLETON_ACTIONS.has(action)) : input,
      newDocumentOptions: (prev) =>
        prev.filter((item) => !singletonTypes.has(item.templateId) && !legacyTypeNames.has(item.templateId)),
    },
  })
}
