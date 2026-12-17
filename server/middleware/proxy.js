import proxyaddr from 'proxy-addr'

// Render ingress must be private. Only walk past a public hop if it is
// Cloudflare's edge. Keep in sync with https://www.cloudflare.com/ips/
const internal = proxyaddr.compile(['loopback', 'uniquelocal'])
const edge = proxyaddr.compile([
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
])

export function proxyTrust(value) {
  const limit = ['1', '2', '3'].includes(value) ? Number(value) : 0
  return (address, index) =>
    index < limit && (internal(address) || (index > 0 && edge(address)))
}
