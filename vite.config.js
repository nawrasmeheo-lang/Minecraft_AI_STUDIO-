import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
 root: fileURLToPath(new URL('./src', import.meta.url)),
 clearScreen:false,
 server:{port:1420,strictPort:true,host:'127.0.0.1'},
 build:{outDir:fileURLToPath(new URL('./dist',import.meta.url)),emptyOutDir:true,target:'es2021',sourcemap:false,reportCompressedSize:false}
});
