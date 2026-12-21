#!/bin/sh
# Docker installs dependencies before the rest of the tree is copied, so there
# is no git checkout yet. Skip quietly in that case; fail in a real clone.
git rev-parse --git-dir >/dev/null 2>&1 || exit 0

# Husky 9 leaves core.hooksPath=.husky/_ in existing clones. Lefthook refuses
# to install until that local setting is gone. Leave a global hooksPath alone.
if [ "$(git config --local --get core.hooksPath 2>/dev/null)" = ".husky/_" ]; then
  git config --local --unset-all core.hooksPath
fi

exec lefthook install
