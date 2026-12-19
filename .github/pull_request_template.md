## Summary

<!-- What changes and why. Link the issue: Closes #123 -->

## Checklist

- [ ] Tests cover the change (rounding changes: positive/negative ties, zeros, large values).
- [ ] `npm run lint`, `npm run typecheck`, `npm test -- --runInBand` and `npm run hardening` pass locally.
- [ ] No hardening gate, bundle or benchmark budget was weakened (or the reason is explained below).
- [ ] Generated data was regenerated with its script, not edited by hand.
- [ ] `CHANGELOG.md` has an entry under **Unpublished**; output changes are under **Breaking changes**.
- [ ] Consumer docs in `docs/` are updated if public usage changed.
