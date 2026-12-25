"""Bounded document extraction without retaining original upload files."""
import io
import re
import zipfile
from pathlib import Path
from fastapi import HTTPException
from pypdf import PdfReader, Configuration, apply_configuration
from docx import Document
from app.core.config import settings

MAX_TEXT = 60_000
MAX_PAGES = 25
MAX_UNCOMPRESSED = 15 * 1024 * 1024
# Limit decoding within each request, including worker threads.
PDF_CONFIGURATION = Configuration(
    maximum_declared_stream_length=MAX_UNCOMPRESSED,
    array_based_stream_maximum_output_length=MAX_UNCOMPRESSED,
    jbig2_maximum_output_length=MAX_UNCOMPRESSED,
    lzw_maximum_output_length=MAX_UNCOMPRESSED,
    run_length_maximum_output_length=MAX_UNCOMPRESSED,
    zlib_maximum_output_length=MAX_UNCOMPRESSED,
    brotli_maximum_output_length=MAX_UNCOMPRESSED,
    image_maximum_buffer_size=MAX_UNCOMPRESSED,
    stream_decoding_work_maximum_length=MAX_UNCOMPRESSED,
    page_tree_maximum_entries=1000,
    page_tree_maximum_page_entries=10000,
)


def clean_filename(name):
    value = name.replace("\\", "/").rsplit("/", 1)[-1]
    value = re.sub(r"[^\w .()-]", "_", value).strip(" .")[:180]
    return value or "resume"


def extract_document(content, extension):
    if extension == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise ValueError("Invalid PDF header")
        with apply_configuration(PDF_CONFIGURATION):
            reader = PdfReader(io.BytesIO(content), strict=True)
            if reader.is_encrypted or len(reader.pages) > MAX_PAGES:
                raise ValueError("Encrypted PDF or too many pages")
            chunks = []
            total = 0
            for page in reader.pages:
                text = page.extract_text() or ""
                total += len(text)
                if total > MAX_TEXT:
                    raise ValueError("Document text limit exceeded")
                chunks.append(text)
            result = "\n".join(chunks)
    elif extension == ".docx":
        if not content.startswith(b"PK\x03\x04"):
            raise ValueError("Invalid DOCX header")
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            members = archive.infolist()
            if (len(members) > 500 or sum(x.file_size for x in members) > MAX_UNCOMPRESSED
                    or "word/document.xml" not in archive.namelist()):
                raise ValueError("Document expansion limit exceeded")
            if any(x.flag_bits & 1 for x in members):
                raise ValueError("Encrypted DOCX entries")
        doc = Document(io.BytesIO(content))
        paragraphs = [p.text for p in doc.paragraphs]
        paragraphs.extend(c.text for t in doc.tables for r in t.rows for c in r.cells)
        result = "\n".join(paragraphs)
    else:
        raise ValueError("Unsupported document")
    if not result.strip() or len(result) > MAX_TEXT:
        raise ValueError("No readable text or document text limit exceeded")
    return result.strip()


def remove_legacy_upload(raw_path):
    """Delete only regular legacy files located under the configured uploads directory."""
    if not raw_path:
        return
    root = Path(settings.UPLOAD_DIR).resolve()
    raw = Path(raw_path)
    if raw.is_symlink():
        raise HTTPException(409, "Legacy file requires administrator cleanup.")
    candidate = raw.resolve()
    if candidate == root or not candidate.is_relative_to(root):
        raise HTTPException(409, "Legacy file requires administrator cleanup.")
    try:
        candidate.unlink(missing_ok=True)
    except OSError:
        raise HTTPException(503, "Could not delete legacy upload. Retry later.")
