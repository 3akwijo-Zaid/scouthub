import 'dart:ui';

import 'package:flutter/material.dart';

/// ScoutHub colours, the same as the web app (web/src/styles/index.css): a pitch at night.
abstract final class Ink {
  static const bg = Color(0xFF0B1120);
  static const surface = Color(0xFF0F1628);
  static const mist = Color(0xFF131A2E);
  static const raised = Color(0xFF1B2540);
  static const line = Color(0xFF8A9CC4);
  static const fg = Color(0xFFEEF2F8);
  static const muted = Color(0xFF9CACD0);
  static const accent = Color(0xFF22C55E);
  static const pitch = Color(0xFF0E3A28);

  /// Paper of the posters: blue for the player looked at, green for his Statistical Twin.
  static const paper = Color(0xFF4E6DB2);
  static const down = Color(0xFFF87171);
  static const warn = Color(0xFFF5B342);
}

/// The one typeface, Archivo, from condensed (62) to wide (125).
TextStyle type(double size, {double weight = 500, double width = 100, Color color = Ink.fg, double? height, double spacing = 0}) => TextStyle(
  fontFamily: 'Archivo',
  fontFamilyFallback: const ['ArchivoExt'],
  fontSize: size,
  color: color,
  height: height,
  letterSpacing: spacing,
  fontVariations: [FontVariation('wght', weight), FontVariation('wdth', width)],
);

/// Headlines: heavy, wide, tight.
TextStyle display(double size, {double width = 112, Color color = Ink.fg}) =>
    type(size, weight: 860, width: width, color: color, height: 0.94, spacing: -size * 0.035);

ThemeData buildTheme() {
  final base = ThemeData(brightness: Brightness.dark, useMaterial3: true, fontFamily: 'Archivo', fontFamilyFallback: const ['ArchivoExt']);
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: color, width: width));
  return base.copyWith(
    scaffoldBackgroundColor: Colors.transparent, // the pitch is behind: see ground.dart
    colorScheme: const ColorScheme.dark(
      primary: Ink.accent, onPrimary: Ink.bg, secondary: Ink.accent, onSecondary: Ink.bg,
      surface: Ink.surface, onSurface: Ink.fg, onSurfaceVariant: Ink.muted, error: Ink.down, onError: Ink.bg, outline: Ink.line,
    ),
    textTheme: base.textTheme.copyWith(bodyLarge: type(16, height: 1.45), bodyMedium: type(15, height: 1.45), bodySmall: type(13, height: 1.4, color: Ink.muted)),
    splashFactory: InkSparkle.splashFactory,
    dividerColor: Ink.line.withValues(alpha: 0.18),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: Ink.raised, contentTextStyle: type(15), behavior: SnackBarBehavior.floating, actionTextColor: Ink.accent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    bottomSheetTheme: const BottomSheetThemeData(backgroundColor: Ink.mist, showDragHandle: true),
    dialogTheme: DialogThemeData(backgroundColor: Ink.mist, titleTextStyle: display(22), contentTextStyle: type(15, height: 1.45)),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: Ink.surface, contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      hintStyle: type(16, color: Ink.muted.withValues(alpha: 0.8)), labelStyle: type(16, color: Ink.muted), floatingLabelStyle: type(14, color: Ink.accent),
      errorStyle: type(13, color: Ink.down), errorMaxLines: 3,
      enabledBorder: border(Ink.line.withValues(alpha: 0.45)), focusedBorder: border(Ink.accent, 2),
      errorBorder: border(Ink.down), focusedErrorBorder: border(Ink.down, 2), disabledBorder: border(Ink.line.withValues(alpha: 0.2)),
    ),
    filledButtonTheme: FilledButtonThemeData(style: _button(Ink.accent, Ink.bg)),
    outlinedButtonTheme: OutlinedButtonThemeData(style: _button(Colors.transparent, Ink.fg).copyWith(side: WidgetStatePropertyAll(BorderSide(color: Ink.line.withValues(alpha: 0.5))))),
    textButtonTheme: TextButtonThemeData(style: ButtonStyle(textStyle: WidgetStatePropertyAll(type(15, weight: 700)), foregroundColor: const WidgetStatePropertyAll(Ink.accent))),
  );
}

ButtonStyle _button(Color background, Color foreground) => ButtonStyle(
  minimumSize: const WidgetStatePropertyAll(Size(64, 52)),
  padding: const WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 22)),
  shape: const WidgetStatePropertyAll(StadiumBorder()),
  textStyle: WidgetStatePropertyAll(type(16, weight: 760)),
  elevation: const WidgetStatePropertyAll(0),
  backgroundColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.disabled) ? background.withValues(alpha: background.a * 0.45) : background),
  foregroundColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.disabled) ? foreground.withValues(alpha: 0.65) : foreground),
);
