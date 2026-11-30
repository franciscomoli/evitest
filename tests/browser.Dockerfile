FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium-driver && rm -rf /var/lib/apt/lists/*
WORKDIR /tests
USER node
CMD ["node", "--test", "browser.test.mjs"]
