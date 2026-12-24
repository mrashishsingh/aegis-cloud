resource "aws_cloudfront_function" "viewer_ip" {
  count = var.alb_enabled ? 1 : 0

  name    = "aegis-staging-viewer-ip"
  runtime = "cloudfront-js-2.0"
  comment = "Forward the CloudFront verified viewer IP"
  publish = true

  code = <<-JS
    function handler(event) {
      var request = event.request;

      request.headers["x-aegis-viewer-ip"] = {
        value: event.viewer.ip
      };

      return request;
    }
  JS
}
