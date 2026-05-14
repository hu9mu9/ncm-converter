// DOM element cache
let elements = {};

/**
 * Initialize UI: cache DOM refs and bind event listeners.
 * @param {Object} handlers - Event handlers: { onFilesSelected, onConvert, onDownload, onConvertAll, onDownloadAll, onClear, onCardClick }
 */
export function initUI(handlers) {
    elements = {
        dropZone: document.getElementById('dropZone'),
        chooseFilesBtn: document.getElementById('chooseFilesBtn'),
        fileInput: document.getElementById('fileInput'),
        fileListSection: document.getElementById('fileListSection'),
        fileList: document.getElementById('fileList'),
        fileCardTemplate: document.getElementById('fileCardTemplate'),
        convertAllBtn: document.getElementById('convertAllBtn'),
        downloadAllBtn: document.getElementById('downloadAllBtn'),
        clearBtn: document.getElementById('clearBtn'),
        metadataPanel: document.getElementById('metadataPanel'),
        coverArt: document.getElementById('coverArt'),
        metaTitle: document.getElementById('metaTitle'),
        metaArtist: document.getElementById('metaArtist'),
        metaAlbum: document.getElementById('metaAlbum'),
        metaFormat: document.getElementById('metaFormat'),
    };

    // Drag & drop
    elements.dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        elements.dropZone.classList.add('dragover');
    });
    elements.dropZone.addEventListener('dragleave', () => {
        elements.dropZone.classList.remove('dragover');
    });
    elements.dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        elements.dropZone.classList.remove('dragover');
        const files = Array.from(e.dataTransfer.files).filter(f => f.name.toLowerCase().endsWith('.ncm'));
        if (files.length > 0) {
            handlers.onFilesSelected(files);
        }
    });

    // Click to browse
    elements.chooseFilesBtn.addEventListener('click', () => {
        elements.fileInput.click();
    });
    elements.fileInput.addEventListener('change', () => {
        const files = Array.from(elements.fileInput.files).filter(f => f.name.toLowerCase().endsWith('.ncm'));
        if (files.length > 0) {
            handlers.onFilesSelected(files);
        }
        elements.fileInput.value = '';
    });

    // Batch actions
    elements.convertAllBtn.addEventListener('click', handlers.onConvertAll);
    elements.downloadAllBtn.addEventListener('click', handlers.onDownloadAll);
    elements.clearBtn.addEventListener('click', handlers.onClear);
}

/**
 * Render the full file list from state.
 */
export function renderFileList(files, handlers) {
    elements.fileList.innerHTML = '';

    if (files.length === 0) {
        elements.fileListSection.style.display = 'none';
        elements.metadataPanel.style.display = 'none';
        return;
    }

    elements.fileListSection.style.display = 'block';

    const template = elements.fileCardTemplate.content.firstElementChild;

    for (const file of files) {
        const card = template.cloneNode(true);
        card.dataset.id = file.id;

        const fileName = card.querySelector('.file-name');
        const fileMeta = card.querySelector('.file-meta');
        const fileStatus = card.querySelector('.file-status');
        const convertBtn = card.querySelector('.convert-btn');
        const downloadBtn = card.querySelector('.download-btn');
        const progressContainer = card.querySelector('.progress-bar-container');
        const progressBar = card.querySelector('.progress-bar');
        const errorMsg = card.querySelector('.error-msg');

        fileName.textContent = file.name;
        fileMeta.textContent = file.size ? formatFileSize(file.size) : '';

        // Status display
        switch (file.status) {
            case 'pending':
                fileStatus.textContent = '待转换';
                fileStatus.className = 'file-status pending';
                convertBtn.style.display = '';
                downloadBtn.style.display = 'none';
                progressContainer.style.display = 'none';
                errorMsg.style.display = 'none';
                break;
            case 'decrypting':
                fileStatus.textContent = `解密中 ${file.progress}%`;
                fileStatus.className = 'file-status decrypting';
                convertBtn.style.display = 'none';
                downloadBtn.style.display = 'none';
                progressContainer.style.display = '';
                progressBar.style.width = file.progress + '%';
                errorMsg.style.display = 'none';
                break;
            case 'completed':
                fileStatus.textContent = '已完成';
                fileStatus.className = 'file-status completed';
                convertBtn.style.display = 'none';
                downloadBtn.style.display = '';
                progressContainer.style.display = '';
                progressBar.style.width = '100%';
                errorMsg.style.display = 'none';
                break;
            case 'error':
                fileStatus.textContent = '失败';
                fileStatus.className = 'file-status error';
                convertBtn.style.display = '';
                downloadBtn.style.display = 'none';
                progressContainer.style.display = 'none';
                errorMsg.style.display = '';
                errorMsg.textContent = file.error || '未知错误';
                break;
        }

        // Bind button events
        convertBtn.addEventListener('click', () => handlers.onConvert(file.id));
        downloadBtn.addEventListener('click', () => handlers.onDownload(file.id));

        // Click card to show metadata
        card.addEventListener('click', (e) => {
            if (e.target.tagName === 'BUTTON') return;
            if (file.status === 'completed' && file.result) {
                showMetadata(file.result);
            }
        });

        elements.fileList.appendChild(card);
    }

    // Update batch button states
    const hasPending = files.some(f => f.status === 'pending' || f.status === 'error');
    const hasCompleted = files.some(f => f.status === 'completed');
    elements.convertAllBtn.disabled = !hasPending;
    elements.downloadAllBtn.disabled = !hasCompleted;
}

/**
 * Update a single file card's display.
 */
export function updateFileCard(file) {
    const card = elements.fileList.querySelector(`[data-id="${file.id}"]`);
    if (!card) return;

    const fileStatus = card.querySelector('.file-status');
    const convertBtn = card.querySelector('.convert-btn');
    const downloadBtn = card.querySelector('.download-btn');
    const progressContainer = card.querySelector('.progress-bar-container');
    const progressBar = card.querySelector('.progress-bar');
    const errorMsg = card.querySelector('.error-msg');

    switch (file.status) {
        case 'decrypting':
            fileStatus.textContent = `解密中 ${file.progress}%`;
            fileStatus.className = 'file-status decrypting';
            convertBtn.style.display = 'none';
            downloadBtn.style.display = 'none';
            progressContainer.style.display = '';
            progressBar.style.width = file.progress + '%';
            break;
        case 'completed':
            fileStatus.textContent = '已完成';
            fileStatus.className = 'file-status completed';
            convertBtn.style.display = 'none';
            downloadBtn.style.display = '';
            progressContainer.style.display = '';
            progressBar.style.width = '100%';
            break;
        case 'error':
            fileStatus.textContent = '失败';
            fileStatus.className = 'file-status error';
            convertBtn.style.display = '';
            downloadBtn.style.display = 'none';
            progressContainer.style.display = 'none';
            errorMsg.style.display = '';
            errorMsg.textContent = file.error || '未知错误';
            break;
    }
}

/**
 * Show metadata in the metadata panel.
 */
export function showMetadata(result) {
    if (!result || !result.metadata) return;

    const meta = result.metadata;
    elements.metadataPanel.style.display = '';

    elements.metaTitle.textContent = meta.title || 'Unknown';
    elements.metaArtist.textContent = meta.artist || 'Unknown';
    elements.metaAlbum.textContent = meta.album || 'Unknown';

    const bitrateStr = meta.bitrate ? ` / ${Math.round(meta.bitrate / 1000)}kbps` : '';
    elements.metaFormat.textContent = (meta.format || 'mp3').toUpperCase() + bitrateStr;

    // Cover art
    elements.coverArt.innerHTML = '';
    if (result.coverBlobUrl) {
        const img = document.createElement('img');
        img.src = result.coverBlobUrl;
        img.alt = '专辑封面';
        elements.coverArt.appendChild(img);
    } else {
        elements.coverArt.innerHTML = `<svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" opacity="0.3">
            <path d="M9 19V6l12-3v13M9 19a2 2 0 01-2 2 2 2 0 01-2-2 2 2 0 012-2h12M9 19a2 2 0 002 2 2 2 0 002-2 2 2 0 00-2-2"/>
        </svg>`;
    }
}

/**
 * Trigger file download in the browser.
 */
export function downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
