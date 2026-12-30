import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../core/pocket.dart';
import '../../shared/halftone.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../players/player_file.dart';

/// Gives a picture to the phone, which offers Instagram, TikTok, WhatsApp or the gallery. Replaced in the tests.
Future<void> Function(Uint8List png, String name, Rect origin) sendPicture = (png, name, origin) => SharePlus.instance.share(
  ShareParams(files: [XFile.fromData(png, mimeType: 'image/png')], fileNameOverrides: [name], sharePositionOrigin: origin),
);

/// Shows the picture before it leaves.
Future<void> showShareCard(BuildContext context, TwinResult result) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  backgroundColor: Night.surface,
  builder: (_) => _Preview(result: result),
);

class _Preview extends StatefulWidget {
  const _Preview({required this.result});

  final TwinResult result;

  @override
  State<_Preview> createState() => _PreviewState();
}

class _PreviewState extends State<_Preview> {
  final _card = GlobalKey();
  bool _busy = false;

  Future<void> _share(BuildContext button) async {
    final box = button.findRenderObject()! as RenderBox, origin = box.localToGlobal(Offset.zero) & box.size;
    setState(() => _busy = true);
    try {
      final boundary = _card.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await boundary.toImage(pixelRatio: 3); // 1080 x 1920, the size of a story
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      image.dispose();
      final name = _fileName(widget.result);
      await sendPicture(data!.buffer.asUint8List(), name, origin);
    } on PlatformException {
      if (mounted) toast(context, 'Le téléphone n’a pas pu partager l’image. Réessayez.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(18, 18, 18, 18),
    child: Column(
      children: [
        Expanded(
          child: FittedBox(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: RepaintBoundary(key: _card, child: MediaQuery.withNoTextScaling(child: ShareCard(result: widget.result))),
            ),
          ),
        ),
        const SizedBox(height: 16),
        SizedBox(
          width: double.infinity,
          child: Builder(
            builder: (button) => FilledButton.icon(onPressed: _busy ? null : () => _share(button), icon: const Icon(Icons.ios_share_rounded), label: const Text('Partager l’image')),
          ),
        ),
      ],
    ),
  );
}

/// Name of the file: "scouthub-mbappe-kane.png".
String _fileName(TwinResult r) {
  String last(String name) => Pocket.plain(name.split(' ').last).replaceAll(RegExp('[^a-z0-9]+'), '');
  return '${['scouthub', last(r.target.name), last(r.twin!.player.name)].where((s) => s.isNotEmpty).join('-')}.png';
}

/// The picture itself, 360 x 640: two faces cut by a diagonal, and the figures that make them twins.
class ShareCard extends StatelessWidget {
  const ShareCard({super.key, required this.result});

  final TwinResult result;

  @override
  Widget build(BuildContext context) {
    final him = result.target, twin = result.twin!;
    final special = twin.gaps.where((g) => result.strengths.contains(g.key)).toList();
    final shown = (special.length >= 3 ? special : [...special, ...([...twin.gaps]..sort((a, b) => a.lost.compareTo(b.lost))).where((g) => !special.contains(g))]).take(3);
    return SizedBox(
      width: 360, height: 640,
      child: ColoredBox(
        color: Night.bg,
        child: Stack(
          children: [
            Positioned(
              left: 0, right: 0, top: 0, height: 372,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Poster(face: (id: him.id, name: him.name), gap: 5, alive: false),
                  ClipPath(clipper: const _Cut(4), child: const ColoredBox(color: Night.fg)),
                  ClipPath(clipper: const _Cut(0), child: Transform.translate(offset: const Offset(62, 0), child: Poster(face: (id: twin.player.id, name: twin.player.name), paper: Night.accent, gap: 5, alive: false))),
                ],
              ),
            ),
            const Positioned(
              left: 0, right: 0, top: 200, height: 173,
              child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg]))),
            ),
            Positioned(
              left: 22, right: 22, top: 300,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(child: _name(him, TextAlign.left)),
                  const SizedBox(width: 12),
                  Expanded(child: _name(twin.player, TextAlign.right)),
                ],
              ),
            ),
            Positioned(
              left: 22, right: 22, top: 388,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text('${f.decimal(twin.score, 0)} %', style: display(76, color: Night.accent, width: 96)),
                  const SizedBox(width: 12),
                  Expanded(child: Padding(padding: const EdgeInsets.only(bottom: 6), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [Text('de profil commun', style: display(20, width: 100)), const SizedBox(height: 5), Text('Chiffres par 90 minutes', style: type(11.5, color: Night.muted))]))),
                ],
              ),
            ),
            Positioned(
              left: 22, right: 22, top: 482,
              child: Column(
                children: [
                  for (final g in shown)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(
                        children: [
                          SizedBox(width: 60, child: Text(f.decimal(g.mine, 2), style: type(19, weight: 840))),
                          Expanded(child: Text(g.label, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(13.5, color: Night.muted))),
                          SizedBox(width: 60, child: Text(f.decimal(g.his, 2), textAlign: TextAlign.right, style: type(19, weight: 840, color: Night.accent))),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            Positioned(
              left: 22, right: 22, bottom: 18,
              child: Row(
                children: [
                  const ShirtIcon(on: true, size: 24),
                  const SizedBox(width: 9),
                  Text('ScoutHub', style: display(17)),
                  const Spacer(),
                  Text(isHeir(result) ? 'La relève' : 'Statistical Twin', style: type(14, weight: 700)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _name(Player p, TextAlign align) => Text(p.name, textAlign: align, maxLines: 3, overflow: TextOverflow.ellipsis, style: display(22, width: 96));
}

/// The right side of a diagonal, [wider] by a few points for the line drawn under it.
class _Cut extends CustomClipper<Path> {
  const _Cut(this.wider);

  final double wider;

  @override
  Path getClip(Size size) => Path()
    ..addPolygon([Offset(size.width * 0.62 - wider, 0), Offset(size.width, 0), Offset(size.width, size.height), Offset(size.width * 0.4 - wider, size.height)], true);

  @override
  bool shouldReclip(_Cut old) => old.wider != wider;
}
