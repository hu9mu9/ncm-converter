import { parseNCMFile } from './ncm-parser.js';
import { decryptRc4Key, decryptMetadata, decryptMusicData, detectAudioFormat } from './ncm-decrypt.js';
import { initUI, renderFileList, updateFileCard, showMetadata, downloadFile } from './ncm-ui.js';

// Application state
const state = {
    files: [],
    idCounter: 0
};

function createFileEntry(file) {
    return {
        id: 'f' + (++state.idCounter),
        name: file.name,
        size: file.size,
        file: file,
        status: 'pending',
        progress: 0,
        error: null,
        result: null
    };
}

async function processFile(fileEntry) {
    fileEntry.status = 'decrypting';
    fileEntry.progress = 0;
    fileEntry.error = null;
    updateFileCard(fileEntry);

    try {
        // 1. Read file as ArrayBuffer
        const buffer = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('文件读取失败'));
            reader.readAsArrayBuffer(fileEntry.file);
        });

        // 2. Parse NCM structure
        const parsed = parseNCMFile(buffer);

        // 3. Decrypt RC4 key
        const rc4Key = decryptRc4Key(parsed.encryptedKeyData);

        // 4. Decrypt metadata
        const metadata = decryptMetadata(parsed.encryptedMetadata);

        // 5. Decrypt music data (chunked, with progress)
        const decryptedMusic = decryptMusicData(parsed.musicData, rc4Key, (pct) => {
            fileEntry.progress = pct;
            updateFileCard(fileEntry);
        });

        // 6. Detect output format
        const format = detectAudioFormat(decryptedMusic, metadata.format);

        // 7. Create cover art blob URL if available
        let coverBlobUrl = null;
        if (parsed.coverImageData && parsed.coverImageData.length > 0) {
            const coverBlob = new Blob([parsed.coverImageData], { type: 'image/jpeg' });
            coverBlobUrl = URL.createObjectURL(coverBlob);
        }

        // 8. Create output blob
        const mimeType = format === 'flac' ? 'audio/flac' : 'audio/mpeg';
        const outputBlob = new Blob([decryptedMusic], { type: mimeType });

        fileEntry.result = {
            blob: outputBlob,
            format: format,
            metadata: metadata,
            coverBlobUrl: coverBlobUrl,
            decryptedData: decryptedMusic
        };

        fileEntry.status = 'completed';
        fileEntry.progress = 100;

        // Show metadata for the first completed file
        showMetadata(fileEntry.result);

    } catch (err) {
        fileEntry.status = 'error';
        fileEntry.error = err.message || '转换失败';
        console.error('Conversion error:', err);
    }

    updateFileCard(fileEntry);
    renderAll();
}

function renderAll() {
    renderFileList(state.files, {
        onConvert: (id) => {
            const entry = state.files.find(f => f.id === id);
            if (entry) processFile(entry);
        },
        onDownload: (id) => {
            const entry = state.files.find(f => f.id === id);
            if (entry && entry.result) {
                const ext = entry.result.format || 'mp3';
                const name = entry.name.replace(/\.ncm$/i, '') + '.' + ext;
                downloadFile(entry.result.blob, name);
            }
        },
        onConvertAll: async () => {
            for (const entry of state.files) {
                if (entry.status === 'pending' || entry.status === 'error') {
                    await processFile(entry);
                }
            }
        },
        onDownloadAll: () => {
            for (const entry of state.files) {
                if (entry.status === 'completed' && entry.result) {
                    const ext = entry.result.format || 'mp3';
                    const name = entry.name.replace(/\.ncm$/i, '') + '.' + ext;
                    downloadFile(entry.result.blob, name);
                }
            }
        },
        onClear: () => {
            // Revoke all cover blob URLs
            for (const f of state.files) {
                if (f.result && f.result.coverBlobUrl) {
                    URL.revokeObjectURL(f.result.coverBlobUrl);
                }
            }
            state.files = [];
            state.idCounter = 0;
            renderAll();
        },
        onCardClick: (id) => {
            const entry = state.files.find(f => f.id === id);
            if (entry && entry.status === 'completed' && entry.result) {
                showMetadata(entry.result);
            }
        }
    });
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
    initUI({
        onFilesSelected: (files) => {
            for (const file of files) {
                // Avoid duplicates by name + size
                const exists = state.files.some(f => f.name === file.name && f.size === file.size);
                if (!exists) {
                    state.files.push(createFileEntry(file));
                }
            }
            renderAll();
        },
        onConvert: (id) => {
            const entry = state.files.find(f => f.id === id);
            if (entry) processFile(entry);
        },
        onDownload: (id) => {
            const entry = state.files.find(f => f.id === id);
            if (entry && entry.result) {
                const ext = entry.result.format || 'mp3';
                const name = entry.name.replace(/\.ncm$/i, '') + '.' + ext;
                downloadFile(entry.result.blob, name);
            }
        },
        onConvertAll: async () => {
            for (const entry of state.files) {
                if (entry.status === 'pending' || entry.status === 'error') {
                    await processFile(entry);
                }
            }
        },
        onDownloadAll: () => {
            for (const entry of state.files) {
                if (entry.status === 'completed' && entry.result) {
                    const ext = entry.result.format || 'mp3';
                    const name = entry.name.replace(/\.ncm$/i, '') + '.' + ext;
                    downloadFile(entry.result.blob, name);
                }
            }
        },
        onClear: () => {
            for (const f of state.files) {
                if (f.result && f.result.coverBlobUrl) {
                    URL.revokeObjectURL(f.result.coverBlobUrl);
                }
            }
            state.files = [];
            state.idCounter = 0;
            renderAll();
        }
    });
});
