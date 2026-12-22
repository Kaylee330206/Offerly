import mammoth from 'mammoth';

export const ACCEPT_EXTS = '.pdf,.docx,.txt,.md,.csv';

export async function parseFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (/\.(txt|md|csv)$/.test(name)) {
    return (await file.text()).trim();
  }
  if (name.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    return res.value.trim();
  }
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
    const doc = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((it) => ('str' in it ? (it as { str: string }).str : ''))
          .join(' '),
      );
    }
    await task.destroy();
    return pages.join('\n').trim();
  }
  throw new Error('支持 PDF / DOCX / TXT / MD / CSV 文件');
}