const http = require('http');
const https = require('https');
const { URL } = require('url');

class Benchmark {
  constructor(url, options = {}) {
    this.url = url;
    this.requests = options.requests || 100;
    this.concurrency = options.concurrency || 10;
    this.method = options.method || 'GET';
    this.headers = options.headers || {};
    this.body = options.body || null;
    this.results = [];
  }

  async run() {
    console.log(`Benchmarking ${this.url}`);
    console.log(`Requests: ${this.requests}, Concurrency: ${this.concurrency}`);

    const startTime = Date.now();
    const batches = Math.ceil(this.requests / this.concurrency);

    for (let i = 0; i < batches; i++) {
      const batchSize = Math.min(this.concurrency, this.requests - i * this.concurrency);
      const promises = [];

      for (let j = 0; j < batchSize; j++) {
        promises.push(this.makeRequest());
      }

      await Promise.all(promises);
    }

    const totalTime = Date.now() - startTime;
    this.printResults(totalTime);
  }

  makeRequest() {
    return new Promise((resolve) => {
      const url = new URL(this.url);
      const client = url.protocol === 'https:' ? https : http;

      const options = {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: this.method,
        headers: this.headers,
      };

      const startTime = Date.now();

      const req = client.request(options, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          const duration = Date.now() - startTime;
          this.results.push({
            statusCode: res.statusCode,
            duration,
            size: data.length,
          });
          resolve();
        });
      });

      req.on('error', (err) => {
        const duration = Date.now() - startTime;
        this.results.push({
          statusCode: 0,
          duration,
          error: err.message,
        });
        resolve();
      });

      if (this.body) {
        req.write(this.body);
      }

      req.end();
    });
  }

  printResults(totalTime) {
    const successful = this.results.filter(r => r.statusCode >= 200 && r.statusCode < 300);
    const failed = this.results.filter(r => r.statusCode === 0 || r.statusCode >= 400);

    const durations = this.results.map(r => r.duration).sort((a, b) => a - b);
    const totalBytes = this.results.reduce((sum, r) => sum + (r.size || 0), 0);

    const min = durations[0];
    const max = durations[durations.length - 1];
    const avg = durations.reduce((sum, d) => sum + d, 0) / durations.length;
    const p50 = durations[Math.floor(durations.length * 0.5)];
    const p95 = durations[Math.floor(durations.length * 0.95)];
    const p99 = durations[Math.floor(durations.length * 0.99)];

    console.log('\nResults:');
    console.log(`  Total time: ${totalTime}ms`);
    console.log(`  Requests/sec: ${(this.requests / (totalTime / 1000)).toFixed(2)}`);
    console.log(`  Successful: ${successful.length}`);
    console.log(`  Failed: ${failed.length}`);
    console.log(`  Total data: ${(totalBytes / 1024).toFixed(2)} KB`);
    console.log('\nLatency:');
    console.log(`  Min: ${min}ms`);
    console.log(`  Max: ${max}ms`);
    console.log(`  Avg: ${avg.toFixed(2)}ms`);
    console.log(`  P50: ${p50}ms`);
    console.log(`  P95: ${p95}ms`);
    console.log(`  P99: ${p99}ms`);
  }
}

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log('Usage: node benchmark.js <url> [options]');
    console.log('Options:');
    console.log('  --requests <n>      Number of requests (default: 100)');
    console.log('  --concurrency <n>   Concurrent requests (default: 10)');
    console.log('  --method <method>   HTTP method (default: GET)');
    process.exit(1);
  }

  const url = args[0];
  const options = {};

  for (let i = 1; i < args.length; i += 2) {
    const key = args[i].replace('--', '');
    const value = args[i + 1];

    if (key === 'requests' || key === 'concurrency') {
      options[key] = parseInt(value, 10);
    } else {
      options[key] = value;
    }
  }

  const benchmark = new Benchmark(url, options);
  benchmark.run().catch(console.error);
}

main();
