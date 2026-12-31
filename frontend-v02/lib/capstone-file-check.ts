const supportedExtensions = new Set([
  "pdf","doc","docx","xls","xlsx","csv","ods","ppt","pptx","py","ipynb","txt","json","zip",
  "png","jpg","jpeg","webp","gif","md","sql","r","rmd","jl","java","kt","kts","scala","sc",
  "c","h","cc","cpp","hpp","cs","go","rs","rb","php","swift","dart","lua","pl","pm","sh",
  "bash","ps1","odt","markdown","js","jsx","ts","tsx","html","htm","css","pbix","twb","twbx"
]);

const startsWithBytes = (data: Uint8Array, signature: number[]) =>
  signature.every((value, index) => data[index] === value);

export async function validateCapstoneFileInBrowser(file: File): Promise<string | null> {
  if (!file.size) return "The selected file is empty.";
  if (file.size > 50 * 1024 * 1024) return "Each project file must be 50 MB or smaller.";
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (!supportedExtensions.has(extension)) return "This file type is not supported.";

  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const signatures: Record<string, number[][]> = {
    pdf: [[0x25,0x50,0x44,0x46,0x2d]],
    doc: [[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]],
    xls: [[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]],
    ppt: [[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]],
    docx: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    xlsx: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    pptx: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    ods: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    odt: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    zip: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    twbx: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    pbix: [[0x50,0x4b,0x03,0x04],[0x50,0x4b,0x05,0x06]],
    png: [[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]],
    jpg: [[0xff,0xd8,0xff]],
    jpeg: [[0xff,0xd8,0xff]],
    gif: [[0x47,0x49,0x46,0x38]],
    webp: [[0x52,0x49,0x46,0x46]]
  };
  const expected = signatures[extension];
  if (expected && !expected.some((signature) => startsWithBytes(head, signature))) {
    return "The file contents do not match the selected file type.";
  }
  if (extension === "webp" && String.fromCharCode(head[8], head[9], head[10], head[11]) !== "WEBP") {
    return "The file contents do not match the selected file type.";
  }

  const textExtensions = new Set([
    "csv","py","txt","json","md","sql","r","rmd","jl","java","kt","kts","scala","sc","c","h",
    "cc","cpp","hpp","cs","go","rs","rb","php","swift","dart","lua","pl","pm","sh","bash","ps1",
    "markdown","twb","js","jsx","ts","tsx","html","htm","css","ipynb"
  ]);
  if (textExtensions.has(extension)) {
    const sample = await file.slice(0, Math.min(file.size, 1024 * 1024)).arrayBuffer();
    const bytes = new Uint8Array(sample);
    if (bytes.includes(0)) return "This text or code file contains binary data.";
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(sample);
    } catch {
      return "Text, code and notebook files must use UTF-8 encoding.";
    }
    if ((extension === "json" || extension === "ipynb") && file.size <= 10 * 1024 * 1024) {
      try {
        const parsed = JSON.parse(await file.text());
        if (extension === "ipynb" && (!parsed || !Array.isArray(parsed.cells) || !Number.isInteger(parsed.nbformat))) {
          return "The notebook does not have a valid Jupyter notebook structure.";
        }
      } catch {
        return "The JSON file is malformed.";
      }
    }
  }

  return null;
}
