declare module 'node-pty' {
  const pty: {
    spawn: (file: string, args?: string[], options?: any) => any;
  };
  export default pty;
}
