# `ctl_corpus/`: frozen, do not edit

This is generated code from **before** the xtensa overload fix, frozen at
`e492f996` together with the runtime it was generated for,
`test/xtensa_control/pre_fix/`. The `ctl_` environments in `../platformio.ini`
build the two together, and CI requires that build to fail on exactly one
error:

```
call of overloaded 'bind_flag_if_eq(...)' is ambiguous
```

That is how CI proves the xtensa check still catches this defect class.

**Leave every line as it is, including the stamps and the includes.** Schema
bumps, runtime bumps and layout changes are for the live fixtures, never this
one. A stamp swept to a newer schema trips the corpus's schema guard, and a
moved include fails on a missing header. Either error fails the build before
the ambiguity is reached, and the control then proves nothing. Both have
happened: schema sweeps from 0.5 to 0.7, and L-1b's include rewrite. They were
undone in cblabs-org/u8g2gl#133.
