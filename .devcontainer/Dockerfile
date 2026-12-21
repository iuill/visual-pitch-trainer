FROM mcr.microsoft.com/devcontainers/typescript-node:5.2.7-22-bookworm@sha256:1496646b51a0aef4e76367a6bd5607a2b2bfeadfdd92026b9f2ec691bc0d25d9

ENV TZ=Asia/Tokyo

RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends locales python-is-python3 python3-venv tzdata \
 && sed -i 's/^# *ja_JP.UTF-8 UTF-8/ja_JP.UTF-8 UTF-8/' /etc/locale.gen \
 && locale-gen ja_JP.UTF-8 \
 && update-locale LANG=ja_JP.UTF-8 LC_ALL=ja_JP.UTF-8 \
 && ln -snf "/usr/share/zoneinfo/$TZ" /etc/localtime \
 && echo "$TZ" > /etc/timezone \
 && chsh -s /bin/bash node \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

ENV LANG=ja_JP.UTF-8 \
    LC_ALL=ja_JP.UTF-8 \
    SHELL=/bin/bash

RUN mkdir -p /home/node/.codex /home/node/.config/gh \
 && chown -R node:node /home/node/.codex /home/node/.config
