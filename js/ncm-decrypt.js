import {
    CORE_KEY_HEX, META_KEY_HEX,
    KEY_XOR_MASK, META_XOR_MASK,
    RC4_BOX_SIZE, META_PREFIX, JSON_PREFIX,
    DECRYPT_CHUNK_SIZE
} from './ncm-constants.js';

/**
 * Decrypt data with AES-128-ECB (no padding).
 * Uses crypto-js since Web Crypto API does not support ECB mode.
 */
function aes128EcbDecrypt(ciphertext, keyHex) {
    // Pad to 16-byte boundary if needed
    let data = ciphertext;
    if (data.length % 16 !== 0) {
        const padded = new Uint8Array(data.length + (16 - data.length % 16));
        padded.set(data);
        data = padded;
    }

    const keyWA = CryptoJS.enc.Hex.parse(keyHex);
    // Convert Uint8Array -> WordArray for ciphertext
    const words = [];
    for (let i = 0; i < data.length; i += 4) {
        words.push(
            (data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]
        );
    }
    const cipherWA = CryptoJS.lib.WordArray.create(words, data.length);

    const decrypted = CryptoJS.AES.decrypt(
        { ciphertext: cipherWA },
        keyWA,
        { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding }
    );

    // Convert back to Uint8Array
    const result = new Uint8Array(decrypted.sigBytes);
    const words2 = decrypted.words;
    for (let i = 0; i < decrypted.sigBytes; i++) {
        result[i] = (words2[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xFF;
    }
    return result;
}

/**
 * Decrypt the RC4 music key from NCM encrypted key data.
 * XOR 0x64 -> AES-128-ECB with CORE_KEY -> strip "neteasecloudmusic" prefix (17 bytes).
 */
export function decryptRc4Key(encryptedKeyData) {
    if (!encryptedKeyData || encryptedKeyData.length === 0) {
        return new Uint8Array(0);
    }

    // Step 1: XOR each byte with 0x64
    const xored = new Uint8Array(encryptedKeyData.length);
    for (let i = 0; i < encryptedKeyData.length; i++) {
        xored[i] = encryptedKeyData[i] ^ KEY_XOR_MASK;
    }

    // Step 2: AES-128-ECB decrypt
    let decrypted = aes128EcbDecrypt(xored, CORE_KEY_HEX);

    // Step 2b: Strip PKCS7 padding
    const padLen = decrypted[decrypted.length - 1];
    if (padLen > 0 && padLen <= 16) {
        let ok = true;
        for (let i = decrypted.length - padLen; i < decrypted.length; i++) {
            if (decrypted[i] !== padLen) { ok = false; break; }
        }
        if (ok) {
            decrypted = decrypted.slice(0, decrypted.length - padLen);
        }
    }

    // Step 3: Skip "neteasecloudmusic" prefix (17 bytes)
    const prefix = new TextDecoder().decode(decrypted.slice(0, 17));
    if (prefix !== "neteasecloudmusic") {
        // If prefix doesn't match, return the full decrypted data as the key
        return decrypted;
    }
    return decrypted.slice(17);
}

/**
 * Decrypt and parse the NCM metadata JSON.
 * XOR 0x63 -> strip META_PREFIX -> base64 decode -> AES-128-ECB with META_KEY -> strip JSON_PREFIX -> JSON.parse
 */
export function decryptMetadata(encryptedMetadata) {
    if (!encryptedMetadata || encryptedMetadata.length === 0) {
        return { title: "Unknown", artist: "Unknown", album: "Unknown", format: "mp3" };
    }

    // Step 1: XOR each byte with 0x63
    const xored = new Uint8Array(encryptedMetadata.length);
    for (let i = 0; i < encryptedMetadata.length; i++) {
        xored[i] = encryptedMetadata[i] ^ META_XOR_MASK;
    }

    // Step 2: Strip "163 key(Don't modify):" prefix (22 bytes)
    const prefix = new TextDecoder().decode(xored.slice(0, META_PREFIX.length));
    if (prefix !== META_PREFIX) {
        throw new Error("Unexpected metadata prefix: " + prefix);
    }
    const base64Data = xored.slice(META_PREFIX.length);

    // Step 3: Base64 decode
    const base64Str = new TextDecoder().decode(base64Data);
    const base64Decoded = base64ToUint8Array(base64Str);

    // Step 4: AES-128-ECB decrypt
    const decrypted = aes128EcbDecrypt(base64Decoded, META_KEY_HEX);

    // Step 5: Strip "music:" prefix (6 bytes) and PKCS7 padding
    const jsonPrefix = new TextDecoder().decode(decrypted.slice(0, JSON_PREFIX.length));
    if (jsonPrefix !== JSON_PREFIX) {
        throw new Error("Unexpected JSON prefix: " + jsonPrefix);
    }
    let jsonBytes = decrypted.slice(JSON_PREFIX.length);

    // Strip PKCS7 padding
    const padLen = jsonBytes[jsonBytes.length - 1];
    if (padLen > 0 && padLen <= 16) {
        let ok = true;
        for (let i = jsonBytes.length - padLen; i < jsonBytes.length; i++) {
            if (jsonBytes[i] !== padLen) { ok = false; break; }
        }
        if (ok) {
            jsonBytes = jsonBytes.slice(0, jsonBytes.length - padLen);
        }
    }

    // Step 6: Parse JSON
    const jsonStr = new TextDecoder().decode(jsonBytes);
    const raw = JSON.parse(jsonStr);

    return {
        title: raw.musicName || "Unknown",
        artist: Array.isArray(raw.artist)
            ? raw.artist.map(a => Array.isArray(a) ? a[0] : a).join(" / ")
            : "Unknown",
        album: raw.album || "Unknown",
        format: raw.format || "mp3",
        bitrate: raw.bitrate || 0,
        coverUrl: raw.albumPic || null,
        musicId: raw.musicId || null,
        duration: raw.duration || null
    };
}

function base64ToUint8Array(base64) {
    const binaryStr = atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
}

/**
 * Build the S-box for the NCM RC4 variant using standard RC4 KSA.
 */
export function buildRc4Box(key) {
    const box = new Uint8Array(RC4_BOX_SIZE);
    for (let i = 0; i < RC4_BOX_SIZE; i++) {
        box[i] = i;
    }
    let j = 0;
    for (let i = 0; i < RC4_BOX_SIZE; i++) {
        j = (j + box[i] + key[i % key.length]) & 0xFF;
        [box[i], box[j]] = [box[j], box[i]];
    }
    return box;
}

/**
 * Decrypt a chunk of music data using the NCM RC4 variant.
 * This is a non-standard RC4: no S-box swap during PRGA,
 * and j = S[i] + i (not j = j + S[i]).
 * The keystream cycles every 256 bytes, allowing chunked parallel decryption.
 */
function decryptMusicChunk(input, box, globalOffset) {
    const output = new Uint8Array(input.length);
    for (let pos = 0; pos < input.length; pos++) {
        const k = pos + globalOffset;
        const i = (k + 1) & 0xFF;
        const j = (box[i] + i) & 0xFF;
        output[pos] = input[pos] ^ box[(box[i] + box[j]) & 0xFF];
    }
    return output;
}

/**
 * Decrypt the entire music data in chunks, with progress callback.
 * @param {Uint8Array} musicData - Encrypted music data
 * @param {Uint8Array} rc4Key - RC4 key bytes
 * @param {function(number): void} onProgress - Progress callback (0-100)
 * @returns {Uint8Array} - Fully decrypted music data
 */
export function decryptMusicData(musicData, rc4Key, onProgress) {
    const box = buildRc4Box(rc4Key);
    const totalLength = musicData.length;

    if (totalLength <= DECRYPT_CHUNK_SIZE) {
        // Small file, decrypt at once
        const result = decryptMusicChunk(musicData, box, 0);
        onProgress && onProgress(100);
        return result;
    }

    // Chunked decryption
    const chunks = [];
    let offset = 0;
    let lastReported = 0;

    while (offset < totalLength) {
        const chunkEnd = Math.min(offset + DECRYPT_CHUNK_SIZE, totalLength);
        const chunk = musicData.slice(offset, chunkEnd);
        chunks.push(decryptMusicChunk(chunk, box, offset));

        const pct = Math.round((chunkEnd / totalLength) * 100);
        if (pct - lastReported >= 1 || pct === 100) {
            lastReported = pct;
            onProgress && onProgress(pct);
        }
        offset = chunkEnd;
    }

    // Concatenate all chunks
    const result = new Uint8Array(totalLength);
    offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
    }

    return result;
}

/**
 * Detect the output audio format from decrypted data signature.
 */
export function detectAudioFormat(decryptedData, metadataFormat) {
    if (decryptedData.length < 4) return metadataFormat || "mp3";

    const b0 = decryptedData[0];
    const b1 = decryptedData[1];
    const b2 = decryptedData[2];
    const b3 = decryptedData[3];

    // FLAC: "fLaC"
    if (b0 === 0x66 && b1 === 0x4C && b2 === 0x61 && b3 === 0x43) {
        return "flac";
    }
    // ID3 tag (MP3)
    if (b0 === 0x49 && b1 === 0x44 && b2 === 0x33) {
        return "mp3";
    }
    // MPEG sync (MP3)
    if (b0 === 0xFF && (b1 & 0xE0) === 0xE0) {
        return "mp3";
    }

    return metadataFormat || "mp3";
}
