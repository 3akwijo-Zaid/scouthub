import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

/** Extracts the text layer of a PDF, page by page. Scanned PDFs without a text layer return empty pages. */
export async function extractPdfText(file: File): Promise<{ text: string; pages: number }> {
  const data = await file.arrayBuffer()
  const task = getDocument({ data })
  const doc = await task.promise
  try {
    const pages: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const line = content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ').trim()
      pages.push(line)
    }
    return { text: pages.filter(Boolean).join('\n\n'), pages: doc.numPages }
  } finally {
    void task.destroy()
  }
}
