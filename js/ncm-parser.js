import {
    MAGIC_HEADER,
    OFFSET_MAGIC, OFFSET_VERSION, OFFSET_KEY_LENGTH, OFFSET_KEY_DATA
} from './ncm-constants.js';

/**
 * Parse an NCM file from an ArrayBuffer.
 * Returns structured object with key data, metadata, cover image, and music data.
 *
 * NCM format layout:
 *   [0-7]    Magic header "CTENFDAM"
 *   [8-9]    Version (usually 0x01 0x00)
 *   [10-13]  Key data length (uint32 LE)
 *   [14..]   Encrypted RC4 key data
 *   [...]     4 bytes: metadata length (uint32 LE)
 *   [...]     Encrypted metadata
 *   [...]     4 bytes: CRC32 (skip)
 *   [...]     5 bytes: gap (skip)
 *   [...]     4 bytes: cover image size (uint32 LE)
 *   [...]     Cover image data
 *   [...]..   Encrypted music data (rest of file)
 */
export function parseNCMFile(arrayBuffer) {
    const buffer = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);

    // Validate magic header
    for (let i = 0; i < MAGIC_HEADER.length; i++) {
        if (buffer[OFFSET_MAGIC + i] !== MAGIC_HEADER[i]) {
            throw new Error("不是有效的 NCM 文件（缺少 CTENFDAM 文件头）");
        }
    }

    // Read version
    const version = [buffer[OFFSET_VERSION], buffer[OFFSET_VERSION + 1]];

    // Read key data length
    const keyLen = dv.getUint32(OFFSET_KEY_LENGTH, true);
    if (keyLen > arrayBuffer.byteLength - OFFSET_KEY_DATA) {
        throw new Error("NCM 文件损坏：密钥数据长度超出文件范围");
    }

    // Extract encrypted key data
    let offset = OFFSET_KEY_DATA;
    let encryptedKeyData = null;
    if (keyLen > 0) {
        encryptedKeyData = buffer.slice(offset, offset + keyLen);
    }
    offset += keyLen;

    // Read metadata length
    if (offset + 4 > arrayBuffer.byteLength) {
        throw new Error("NCM 文件损坏：无法读取元数据长度");
    }
    const metaLen = dv.getUint32(offset, true);
    offset += 4;

    // Extract encrypted metadata
    if (offset + metaLen > arrayBuffer.byteLength) {
        throw new Error("NCM 文件损坏：元数据长度超出文件范围");
    }
    const encryptedMetadata = buffer.slice(offset, offset + metaLen);
    offset += metaLen;

    // Skip 4 bytes CRC + 5 bytes gap = 9 bytes
    offset += 9;

    // Read cover image size
    if (offset + 4 > arrayBuffer.byteLength) {
        throw new Error("NCM 文件损坏：无法读取封面图片大小");
    }
    const imageSize = dv.getUint32(offset, true);
    offset += 4;

    // Extract cover image data
    let coverImageData = null;
    if (imageSize > 0 && offset + imageSize <= arrayBuffer.byteLength) {
        coverImageData = buffer.slice(offset, offset + imageSize);
    }
    offset += imageSize;

    // Remaining data is encrypted music
    if (offset >= arrayBuffer.byteLength) {
        throw new Error("NCM 文件损坏：没有音乐数据");
    }
    const musicData = buffer.slice(offset);

    return {
        version,
        encryptedKeyData,
        encryptedMetadata,
        coverImageData,
        musicData
    };
}
