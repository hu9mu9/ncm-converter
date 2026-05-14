// Magic header: "CTENFDAM"
export const MAGIC_HEADER = [0x43, 0x54, 0x45, 0x4E, 0x46, 0x44, 0x41, 0x4D];

// Core AES key for decrypting the RC4 music key (hex of "hzHRAmso5kInbaxW")
export const CORE_KEY_HEX = "687a4852416d736f356b496e62617857";

// Meta AES key for decrypting the metadata JSON
export const META_KEY_HEX = "2331346C6A6B5F215C5D2630553C2728";

// XOR masks
export const KEY_XOR_MASK = 0x64;
export const META_XOR_MASK = 0x63;

// RC4 S-box size
export const RC4_BOX_SIZE = 256;

// Metadata prefixes to strip
export const META_PREFIX = "163 key(Don't modify):";
export const JSON_PREFIX = "music:";

// Chunk size for music data decryption (1 MB)
export const DECRYPT_CHUNK_SIZE = 1024 * 1024;

// File parsing offsets
export const OFFSET_MAGIC = 0;
export const OFFSET_VERSION = 8;
export const OFFSET_KEY_LENGTH = 10;
export const OFFSET_KEY_DATA = 14;
