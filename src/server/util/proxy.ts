// https://www.cloudflare.com/ips/
const CLOUDFLARE_IP_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
]

/**
 * Proxies whose X-Forwarded-For entries Express may believe, so req.ip is the
 * first address to their left: the visitor. nginx on the instance is loopback
 * and the load balancer is in the VPC. Cloudflare counts only while it fronts
 * the app; otherwise a Cloudflare Worker could forge the header.
 */
const trustedProxies = (behindCloudflare: boolean) => [
  'loopback',
  'uniquelocal',
  ...(behindCloudflare ? CLOUDFLARE_IP_RANGES : []),
]

export default trustedProxies
