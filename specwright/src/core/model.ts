/** What Specwright knows about a page. Everything later works from this, never from raw HTML. */
export type FieldKind = 'text' | 'email' | 'password' | 'tel' | 'url' | 'number' | 'date' | 'search' | 'textarea' | 'select' | 'checkbox' | 'radio';
export interface Field { name: string; role: string; kind: FieldKind; required: boolean; options: string[]; min?: string; max?: string; minLength?: number; pattern?: boolean }
export interface Form { name: string; fields: Field[]; submit: string | null }
export interface Link { name: string; href: string }
export interface Issue { problem: string; element: string }
export interface PageModel { url: string; title: string; headings: { level: number; name: string }[]; forms: Form[]; links: Link[]; buttons: string[]; issues: Issue[] }

export type Step =
  | { do: 'fill'; role: string; name: string; value: string }
  | { do: 'select'; name: string; value: string }
  | { do: 'check'; role: string; name: string }
  | { do: 'click'; role: 'button' | 'link'; name: string }
  | { do: 'see'; role: string; name: string }
  | { do: 'value'; role: string; name: string; value: string }
  | { do: 'invalid'; role: string; name: string }
  | { do: 'valid'; role: string; name: string }
  | { do: 'title'; value: string }
  | { do: 'href'; name: string; value: string };
export interface TestCase { id: string; title: string; kind: 'Page' | 'Form' | 'Links' | 'AI'; steps: Step[]; todo?: string }
