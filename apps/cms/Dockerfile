# Patched vendor runtime; package the folder extension in a separate build stage.
# Both stages pin multi-platform digests. Do not replace the vendor's Node or
# pnpm/native-module layout. npm is available only in the packaging stage.
#
# directus-extension-sync@3.0.6 declares `host: "^11.0.0"`, so Directus 12 refuses
# to load it. The patch step widens that range. Remove it when
# `npm view directus-extension-sync 'directus:extension'` shows a host covering ^12.
#
# The Railway service needs IP_TRUST_PROXY=true, one of LICENSE_KEY or LICENSE_TOKEN
# (a fresh instance refuses this schema without it, and activation binds to PUBLIC_URL),
# and health checks on /server/ping, because /server/health requires sign-in.
# Migrations write at boot: test database recovery before starting an upgraded image.
#
# Build context: apps/cms/ only.

FROM node:22.23.4-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914 AS sync-extension

WORKDIR /extension-build

# Install the extension as a folder under EXTENSIONS_PATH (/directus/extensions).
# Never `npm install` into /directus: its node_modules is a pnpm-symlinked layout
# that npm rewrites, which breaks Directus's own imports.
# The endpoint has no runtime dependencies. Verify the exact published tarball
# before extraction. The checks fail the image build when the patch stops matching.
RUN npm pack directus-extension-sync@3.0.6 --ignore-scripts --registry=https://registry.npmjs.org --pack-destination /tmp --quiet \
	&& node -e "const fs=require('node:fs');const crypto=require('node:crypto');const actual='sha512-'+crypto.createHash('sha512').update(fs.readFileSync('/tmp/directus-extension-sync-3.0.6.tgz')).digest('base64');if(actual!=='sha512-Kb7MArnFtLel85/o5ZmLBjz10WXtOYXvxYXqo/DzxtvK8VHnNxTva6A6mYntMMk8rnEoaEJoPBbltujqTzi6/A==')throw new Error('sync extension integrity mismatch');" \
	&& mkdir extension \
	&& tar -xzf /tmp/directus-extension-sync-3.0.6.tgz -C extension --strip-components=1 \
	&& rm /tmp/directus-extension-sync-3.0.6.tgz \
	&& node -e "const fs=require('node:fs');const p='extension/package.json';const j=JSON.parse(fs.readFileSync(p,'utf8'));if(j.name!=='directus-extension-sync'||j.version!=='3.0.6'||j['directus:extension'].host!=='^11.0.0'||Object.keys(j.dependencies||{}).length)throw new Error('unexpected sync extension package');fs.accessSync('extension/'+j['directus:extension'].path);j['directus:extension'].host='^11.0.0 || ^12.0.0';fs.writeFileSync(p,JSON.stringify(j,null,2));"

FROM node:22.23.4-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914 AS article-editor
WORKDIR /article-editor
COPY extensions/article-editor/package*.json ./
RUN npm ci --ignore-scripts --registry=https://registry.npmjs.org
COPY extensions/article-editor/src ./src
RUN npm run build

FROM directus/directus:12.5.1@sha256:ef6fc027605ea659a972356e0c35fd7f88b02118b0b3a322dafbec3cc709fdab

WORKDIR /directus

COPY --from=sync-extension --chown=node:node /extension-build/extension /directus/extensions/directus-extension-sync

COPY --chown=node:node extensions/noindex /directus/extensions/directus-extension-noindex
COPY --from=article-editor --chown=node:node /article-editor/package.json /directus/extensions/directus-extension-article-editor/package.json
COPY --from=article-editor --chown=node:node /article-editor/dist /directus/extensions/directus-extension-article-editor/dist

USER node
