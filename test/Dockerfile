FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates chromium curl fonts-noto-cjk git unzip
WORKDIR /lab
RUN curl --fail --location --retry 3 https://codeload.github.com/SillyTavern/SillyTavern/zip/82b64a45c -o st.zip \
    && echo "ac7e9f4b1983752bbc5087368d8b59d542b7c76cdee0228d48d8eeb08cd56468  st.zip" | sha256sum --check - \
    && unzip -q st.zip \
    && cd SillyTavern-82b64a45c && npm ci --ignore-scripts --no-fund --no-audit
RUN npm install --ignore-scripts --no-fund --no-audit --no-save playwright@1.62.1
ENV TC_CHROME=/usr/bin/chromium
COPY connect.mjs ./
COPY extension ./extension
COPY server ./server
COPY test/live.cjs test/capsule.test.mjs ./test/
USER node
CMD ["sh","-c","node --test test/capsule.test.mjs && node test/live.cjs SillyTavern-82b64a45c"]
