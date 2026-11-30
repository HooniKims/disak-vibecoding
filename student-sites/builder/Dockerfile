# Isolated build service for student-sites. Build context: the student-sites folder.
FROM node:22-alpine
RUN apk add --no-cache iptables iptables-legacy && addgroup -g 10001 build && adduser -D -H -u 10001 -G build -s /sbin/nologin build
WORKDIR /app
COPY builder/server.js builder/extract.js builder/pack.js builder/registry-proxy.js builder/bundle.js ./
RUN printf '{"type":"module"}\n' > package.json
ENV NODE_ENV=production
EXPOSE 8091
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.BUILDER_PORT||8091)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
