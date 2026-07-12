process.on('unhandledRejection', (e) => { console.log('caught:', e.message); });
setTimeout(() => { console.log('timeout done'); }, 2000);
(async () => {
    throw new Error('test');
})();
console.log('started');
