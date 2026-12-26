import '@fontsource/allura/400.css';

/** A name written the way a signature looks. */
export const Signature = ({ name }: { name: string }) => <span style={{ display: 'block', fontFamily: 'Allura, cursive', fontSize: 36, lineHeight: 1.25, overflowWrap: 'anywhere', textTransform: 'none', letterSpacing: 0 }}>{name}</span>;
