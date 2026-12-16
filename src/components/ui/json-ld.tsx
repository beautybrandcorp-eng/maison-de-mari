/** Разметка schema.org для поисковиков: Google и Яндекс показывают по ней бренд, цену и фото в выдаче */
export function JsonLd({ data }: { data: object }) {
  // «<» экранируется, чтобы текст описания не мог закрыть тег script
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
