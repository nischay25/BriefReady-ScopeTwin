import type { ComponentType } from 'react'
import type { PreviewComponent } from '../scope.generated'
import { useLanguage } from '../language-context'

type Items = { items: string[] }

// Item text is always a direct child of the list item so each label is exposed
// exactly once. All chrome is decorative CSS or aria-hidden markup.

function Fields({ items }: Items) {
  return <ul className="mini-list mini-form">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Menu({ items }: Items) {
  return <ul className="mini-nav">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Cards({ items }: Items) {
  return <ul className="mini-cards">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Rows({ items }: Items) {
  return <ul className="mini-list mini-rows">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Slots({ items }: Items) {
  return <ul className="mini-slots">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Steps({ items }: Items) {
  return <ol className="mini-steps">{items.map((item, index) => <li key={index}>{item}</li>)}</ol>
}

function Queue({ items }: Items) {
  return <ol className="mini-queue">{items.map((item, index) => <li key={index}>{item}</li>)}</ol>
}

function Review({ items }: Items) {
  return (
    <div className="mini-confirm">
      <span className="mini-check" aria-hidden="true" />
      <ul className="mini-list mini-rows">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    </div>
  )
}

const registry: Record<PreviewComponent['kind'], { label: string; view: ComponentType<Items> }> = {
  form: { label: 'Form', view: Fields },
  navigation: { label: 'Navigation', view: Menu },
  product_list: { label: 'Catalogue', view: Cards },
  cart: { label: 'Cart', view: Rows },
  calendar: { label: 'Calendar', view: Slots },
  time_slots: { label: 'Time slots', view: Slots },
  checkout: { label: 'Checkout', view: Steps },
  dashboard: { label: 'Dashboard', view: Rows },
  approval: { label: 'Approval queue', view: Queue },
  confirmation: { label: 'Confirmation', view: Review },
  workflow: { label: 'Workflow', view: Steps },
}

export function Preview({ component }: { component: PreviewComponent }) {
  const { t } = useLanguage()
  const kind = Object.hasOwn(registry, component.kind) ? component.kind : 'workflow'
  const { label, view: View } = registry[kind]
  return (
    <div className="preview-surface" data-preview={kind}>
      <div className="preview-chrome">
        <span className="preview-tab"><span className="preview-type-icon" aria-hidden="true" />{t(label)}</span>
        <span className="preview-window-icon" aria-hidden="true" />
      </div>
      <div className="preview-screen">
        <div className="preview-appbar">
          <span className="preview-appname">{component.title}</span>
        </div>
        <View items={component.items} />
      </div>
    </div>
  )
}
