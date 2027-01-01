import 'dart:math' show min;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/cut_out.dart';
import '../../shared/services.dart';
import '../../shared/tilt.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../players/players_page.dart';
import 'heirs.dart';

/// "La relève": a star everybody knows, and the kid who already plays like him.
/// A port of web/src/features/heirs/HeirsPage.tsx.
class HeirsPage extends StatelessWidget {
  const HeirsPage({super.key, this.player});

  /// The chosen star. Null shows the picker.
  final int? player;

  @override
  Widget build(BuildContext context) {
    final id = player;
    return id == null
        ? _Choose(onPick: (p) => _pick(context, p))
        : _Succession(key: ValueKey(id), id: id, onPick: (p) => _pick(context, p));
  }

  /// Going on from a star pushes a new succession, so back returns to the previous one / the picker.
  void _pick(BuildContext context, int id) => context.push('/releve?joueur=$id');
}

/// Which star? The best known ones walk past under the search.
class _Choose extends StatefulWidget {
  const _Choose({required this.onPick});

  final ValueChanged<int> onPick;

  @override
  State<_Choose> createState() => _ChooseState();
}

class _ChooseState extends State<_Choose> {
  List<Player>? _stars;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    try {
      final page = await Services.of(context).api.get<Json>('/players', query: {'page': 0, 'size': 100, 'sort': 'marketValue', 'direction': 'desc'});
      final stars = <Player>[];
      for (final item in page['content'] as List? ?? const []) {
        final j = item as Json;
        if (j['position'] == 'Goalkeeper' || j['goalsP90'] == null) continue;
        final p = Player.fromJson(j);
        if ((p.age ?? 0) < starAge) continue;
        stars.add(p);
      }
      stars.sort((a, b) => (b.marketValue ?? 0).compareTo(a.marketValue ?? 0));
      if (mounted) setState(() => _stars = stars.take(36).toList());
    } on ApiError {
      if (mounted) setState(() => _stars = const []);
    }
  }

  @override
  Widget build(BuildContext context) {
    final stars = _stars;
    final even = stars == null ? const <Player>[] : [for (var i = 0; i < stars.length; i += 2) stars[i]];
    final odd = stars == null ? const <Player>[] : [for (var i = 1; i < stars.length; i += 2) stars[i]];
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        leading: context.canPop()
            ? IconButton(tooltip: 'Retour', icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop())
            : null,
      ),
      body: SafeArea(
        top: false,
        child: ListView(
          padding: const EdgeInsets.only(bottom: 30),
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  StretchTitle('Qui est', size: 43, width: 116),
                  StretchTitle('votre star ?', size: 58, color: Night.accent, width: 66),
                  const SizedBox(height: 16),
                  Text(
                    'Donnez son nom. ScoutHub cherche, chez les jeunes des cinq grands championnats, celui qui joue déjà comme lui.',
                    style: type(17, color: Night.muted, height: 1.45),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(height: 360, child: PlayerSearch(onPick: (p) => widget.onPick(p.id))),
            if (stars != null && stars.isNotEmpty) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 10, 18, 6),
                child: Text('Ou choisissez parmi les plus connus', style: type(13, weight: 700, color: Night.muted)),
              ),
              for (final row in [even, odd])
                SizedBox(
                  height: 172,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 4),
                    itemCount: row.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 10),
                    itemBuilder: (context, j) => _StarCard(player: row[j], onTap: () => widget.onPick(row[j].id)),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _StarCard extends StatelessWidget {
  const _StarCard({required this.player, required this.onTap});

  final Player player;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: 'La relève de ${player.name}',
    excludeSemantics: true,
    child: InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: SizedBox(
        width: 122,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Expanded(child: Center(child: CutOut(face: (id: player.id, name: player.name), size: 112))),
            const SizedBox(height: 4),
            Text(player.name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: type(14.5, weight: 800)),
          ],
        ),
      ),
    ),
  );
}

/// One star and his heir, side by side on two posters torn apart.
class _Succession extends StatefulWidget {
  const _Succession({super.key, required this.id, required this.onPick});

  final int id;
  final ValueChanged<int> onPick;

  @override
  State<_Succession> createState() => _SuccessionState();
}

class _SuccessionState extends State<_Succession> {
  final _scroll = ScrollController();
  Heirs? _data;
  String? _error;
  var _loading = true;
  var _index = 0, _starFront = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await heirsOf(Services.of(context).api, widget.id);
      if (mounted) {
        setState(() {
          _data = data;
          _loading = false;
        });
      }
    } on ApiError catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  Future<void> _share(Twin heir, Player target) async {
    try {
      await SharePlus.instance.share(
        ShareParams(
          title: 'La relève de ${target.name}',
          text: '${heir.player.name}, ${heir.player.age ?? 0} ans, joue déjà comme ${target.name}.',
        ),
      );
    } on Exception {
      if (mounted) toast(context, 'Le partage n’est pas disponible.');
    }
  }

  void _pickHeir(int i) {
    HapticFeedback.selectionClick();
    setState(() {
      _index = i;
      _starFront = false;
    });
    if (_scroll.hasClients) {
      _scroll.animateTo(0, duration: const Duration(milliseconds: 450), curve: Curves.easeOutCubic);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      backgroundColor: Colors.transparent,
      surfaceTintColor: Colors.transparent,
      leading: context.canPop()
          ? IconButton(tooltip: 'Retour', icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop())
          : null,
    ),
    body: SafeArea(
      top: false,
      child: _loading
          ? const Center(child: CircularProgressIndicator(color: Night.accent, semanticsLabel: 'Recherche de sa relève'))
          : _error != null
          ? Empty(
              title: 'Pas de relève à montrer',
              text: _error!,
              action: FilledButton(onPressed: () => context.go('/releve'), child: const Text('Choisir une autre star')),
            )
          : _content(context, _data!),
    ),
  );

  Widget _content(BuildContext context, Heirs data) {
    final target = data.star.target, heir = data.heirs.isEmpty ? null : data.heirs[_index];
    if (heir == null) {
      return ListView(
        controller: _scroll,
        padding: const EdgeInsets.fromLTRB(18, 0, 18, 30),
        children: [
          const SizedBox(height: 6),
          StretchTitle('Personne.', size: 52),
          StretchTitle('Pas encore.', size: 52),
          const SizedBox(height: 16),
          Text.rich(
            TextSpan(
              text: 'Aucun joueur de 23 ans ou moins, à moins de ${f.money(discoveryValue)}, n’atteint la moitié des chiffres de ',
              children: [TextSpan(text: target.name, style: type(17, weight: 800)), const TextSpan(text: ' là où il est fort. C’est aussi à ça qu’on reconnaît une star.')],
            ),
            style: type(17, color: Night.muted, height: 1.45),
          ),
          if (data.kids.isNotEmpty) _Kids(kids: data.kids, star: target.name),
          const SizedBox(height: 24),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              FilledButton(onPressed: () => context.go('/releve'), child: const Text('Choisir une autre star')),
              OutlinedButton(onPressed: () => context.go('/'), child: const Text('Voir les moins de 18 ans')),
            ],
          ),
        ],
      );
    }

    final kid = heir.player;
    return ListView(
      controller: _scroll,
      padding: EdgeInsets.only(bottom: 30 + MediaQuery.paddingOf(context).bottom),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 0, 18, 8),
          child: Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => context.go('/releve'),
              style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: Night.muted, textStyle: type(14, weight: 600)),
              child: const Text('Changer de star'),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: _RelayHero(
            star: target,
            heir: heir,
            starFront: _starFront,
            onStarFront: () => setState(() => _starFront = true),
            onKidFront: () => setState(() => _starFront = false),
            onShare: () => _share(heir, target),
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 18),
          child: _Common(star: target.name, heir: heir, strengths: data.star.strengths),
        ),
        if (data.heirs.length > 1)
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 40, 18, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  data.maxAge > 21 ? 'Aucun de moins de 21 ans : voici les moins de 23' : 'Ils jouent aussi comme lui',
                  style: display(24, width: 100),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  height: 212,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: data.heirs.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (context, i) => _HeirCard(heir: data.heirs[i], selected: i == _index, onTap: () => _pickHeir(i)),
                  ),
                ),
              ],
            ),
          ),
        if (data.kids.isNotEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18),
            child: _Kids(kids: data.kids, star: target.name),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 40, 18, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Une autre star ?', style: type(15, weight: 700)),
              const SizedBox(height: 8),
              SizedBox(height: 300, child: PlayerSearch(onPick: (p) => widget.onPick(p.id))),
              const SizedBox(height: 8),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  OutlinedButton(onPressed: () => context.push('/joueurs/${kid.id}'), child: Text('La fiche de ${kid.name}')),
                  TextButton(onPressed: () => context.push('/joueurs/${target.id}/duel?contre=${kid.id}'), child: const Text('Les mettre face à face')),
                ],
              ),
              const SizedBox(height: 18),
              Text(
                'Comparés sur huit gestes par 90 minutes. Un jeune qui joue comme lui n’est pas promis à la même carrière : c’est une bonne raison d’aller le voir. Les équipes de jeunes et les académies n’ont pas de statistiques publiques, on part donc de ceux qui jouent déjà avec les pros.',
                style: type(13, color: Night.muted, height: 1.45),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// The hero: two posters torn apart.

class _TornClipper extends CustomClipper<Path> {
  const _TornClipper({required this.left});

  final bool left;

  @override
  Path getClip(Size size) {
    final path = Path();
    if (left) {
      path.moveTo(0, 0);
      for (var k = 0; k < 15; k++) {
        path.lineTo(size.width * (k.isEven ? 0.48 : 0.56), size.height * k / 14);
      }
      path.lineTo(0, size.height);
    } else {
      path.moveTo(size.width, 0);
      path.lineTo(size.width, size.height);
      for (var k = 14; k >= 0; k--) {
        path.lineTo(size.width * (k.isEven ? 0.48 : 0.56), size.height * k / 14);
      }
    }
    return path..close();
  }

  @override
  bool shouldReclip(_TornClipper old) => old.left != left;
}

class _TearPainter extends CustomPainter {
  const _TearPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final seam = Path()..moveTo(w * 0.48, 0);
    for (var k = 1; k < 15; k++) {
      seam.lineTo(w * (k.isEven ? 0.48 : 0.56), h * k / 14);
    }
    Paint stroke(Color color, double width) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round
      ..color = color;
    canvas
      ..drawPath(seam, stroke(Night.bg.withValues(alpha: 0.9), 7))
      ..drawPath(seam, stroke(Night.line.withValues(alpha: 0.9), 2));
    _dashed(canvas, seam, stroke(Night.accent.withValues(alpha: 0.55), 1), 2, 5);

    final arc = Path()
      ..moveTo(w * 0.18, h * 0.34)
      ..cubicTo(w * 0.38, h * 0.10, w * 0.62, h * 0.10, w * 0.82, h * 0.34);
    canvas.drawPath(arc, stroke(Night.bg.withValues(alpha: 0.55), 5));
    canvas.drawPath(arc, stroke(Night.accent.withValues(alpha: 0.72), 1.2));

    // Chevrons crossing the tear toward the heir.
    final arrow = Paint()..color = Night.accent.withValues(alpha: 0.7);
    for (var i = 0; i < 3; i++) {
      final x = w * (0.54 + i * 0.03), y = h * (0.30 + i * 0.20);
      final path = Path()
        ..moveTo(x, y - 7)
        ..lineTo(x, y + 7)
        ..lineTo(x + 12, y)
        ..close();
      canvas.drawPath(path, arrow);
    }
  }

  void _dashed(Canvas canvas, Path path, Paint paint, double dash, double gap) {
    final dashed = Path();
    for (final metric in path.computeMetrics()) {
      var d = 0.0;
      while (d < metric.length) {
        final end = min(d + dash, metric.length);
        dashed.addPath(metric.extractPath(d, end), Offset.zero);
        d += dash + gap;
      }
    }
    canvas.drawPath(dashed, paint);
  }

  @override
  bool shouldRepaint(_TearPainter old) => false;
}

class _RelayHero extends StatelessWidget {
  const _RelayHero({
    required this.star,
    required this.heir,
    required this.starFront,
    required this.onStarFront,
    required this.onKidFront,
    required this.onShare,
  });

  final Player star;
  final Twin heir;
  final bool starFront;
  final VoidCallback onStarFront, onKidFront, onShare;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final height = (width * 1.34).clamp(520.0, 620.0);
    final kid = heir.player;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 10),
      child: SizedBox(
        height: height,
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(34),
            boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.28), blurRadius: 34, offset: const Offset(0, 16))],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(34),
            child: ColoredBox(
              color: const Color(0xFF0A101D),
              child: LayoutBuilder(
                builder: (context, box) {
                  final w = box.maxWidth, h = box.maxHeight;
                  final starFigure = _RelayFigure(
                    key: const ValueKey('star-figure'),
                    id: star.id,
                    name: star.name,
                    front: starFront,
                    width: h * 0.72 * 0.76,
                    height: h * 0.72,
                    left: w * 0.03,
                    onTap: onStarFront,
                  );
                  final kidFigure = _RelayFigure(
                    key: const ValueKey('kid-figure'),
                    id: kid.id,
                    name: kid.name,
                    front: !starFront,
                    width: h * 0.86 * 0.76,
                    height: h * 0.86,
                    right: w * 0.01,
                    onTap: onKidFront,
                  );
                  return Stack(
                    clipBehavior: Clip.hardEdge,
                    children: [
                      Positioned.fill(
                        child: ClipPath(
                          clipper: const _TornClipper(left: true),
                          child: Stack(children: [
                            const Positioned.fill(
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  gradient: LinearGradient(
                                    begin: Alignment.topLeft,
                                    end: Alignment.bottomRight,
                                    colors: [Color(0xFF1A2C52), Color(0xFF0A101D)],
                                  ),
                                ),
                              ),
                            ),
                            const Positioned.fill(
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  gradient: RadialGradient(center: Alignment(-0.35, -0.35), radius: 1.0, colors: [Color(0x664E6DB2), Color(0x004E6DB2)]),
                                ),
                              ),
                            ),
                            Positioned(left: 22, top: 24, child: _SideLabel('LA STAR', color: const Color(0xFF93B3FF))),
                            Positioned(
                              left: 10, bottom: h * 0.19,
                              child: ExcludeSemantics(
                                child: Text(star.name, maxLines: 1, softWrap: false, style: type(40, weight: 860, width: 64, color: const Color(0x3D8FAEFF), height: 0.9)),
                              ),
                            ),
                          ]),
                        ),
                      ),
                      Positioned.fill(
                        child: ClipPath(
                          clipper: const _TornClipper(left: false),
                          child: Stack(children: [
                            const Positioned.fill(
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  gradient: LinearGradient(
                                    begin: Alignment.topRight,
                                    end: Alignment.bottomLeft,
                                    colors: [Color(0xFF103621), Color(0xFF0A101D)],
                                  ),
                                ),
                              ),
                            ),
                            Positioned.fill(
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  gradient: RadialGradient(center: const Alignment(0.35, -0.35), radius: 1.0, colors: [Night.accent.withValues(alpha: 0.32), const Color(0x0022C55E)]),
                                ),
                              ),
                            ),
                            Positioned(right: 22, top: 24, child: _SideLabel('LA RELÈVE', color: Night.accent.withValues(alpha: 0.92))),
                            Positioned(
                              right: 8, bottom: h * 0.19,
                              child: ExcludeSemantics(
                                child: Text(kid.name, maxLines: 1, softWrap: false, textDirection: TextDirection.rtl, style: type(40, weight: 860, width: 64, color: Night.accent.withValues(alpha: 0.28), height: 0.9)),
                              ),
                            ),
                          ]),
                        ),
                      ),
                      const Positioned.fill(child: IgnorePointer(child: CustomPaint(painter: _TearPainter()))),
                      if (starFront) ...[kidFigure, starFigure] else ...[starFigure, kidFigure],
                      Positioned(
                        top: h * 0.06, left: 0, right: 0,
                        child: IgnorePointer(
                          child: Center(
                            child: Container(
                              width: 74, height: 74,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF6EF2A2), Color(0xFF22C55E)]),
                                boxShadow: [BoxShadow(color: Night.accent.withValues(alpha: 0.45), blurRadius: 28, offset: const Offset(0, 10))],
                                border: Border.all(color: const Color(0xFF0A101D), width: 3),
                              ),
                              alignment: Alignment.center,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Padding(
                                  padding: const EdgeInsets.all(10),
                                  child: Text.rich(
                                    TextSpan(children: [
                                      TextSpan(text: '${heir.score.round()}', style: display(28, color: const Color(0xFF072012), width: 100)),
                                      TextSpan(text: ' %', style: type(12, weight: 800, color: const Color(0xFF072012))),
                                    ]),
                                    textAlign: TextAlign.center,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      Positioned(
                        left: 0, right: 0, bottom: 0, height: 240,
                        child: const IgnorePointer(
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000A101D), Color(0xB30A101D), Color(0xF20A101D)]),
                            ),
                          ),
                        ),
                      ),
                      Positioned(left: 22, right: 22, bottom: 24, child: _heroFoot(star, heir)),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _heroFoot(Player star, Twin heir) {
    final kid = heir.player;
    final words = kid.name.split(' ');
    final lines = words.length > 1 ? [words.first, words.sublist(1).join(' ')] : [kid.name];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('La relève de ${star.name}', style: type(15, weight: 600, color: Night.fg.withValues(alpha: 0.86))),
        const SizedBox(height: 6),
        for (final line in lines)
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: StretchTitle(line, size: 48, color: const Color(0xFF62E89A), maxLines: 1, width: 100),
          ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 22,
          runSpacing: 10,
          crossAxisAlignment: WrapCrossAlignment.end,
          children: [
            _Fact(value: '${kid.age ?? 0}', unit: 'ans', label: [f.role(kid.role), ?kid.club].where((s) => s.isNotEmpty).join(', ')),
            _Fact(value: '${heir.score.round()}', unit: '%', label: 'de jeu en commun'),
          ],
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 5),
          decoration: BoxDecoration(
            color: const Color(0xCC0A101D),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: Colors.white.withValues(alpha: 0.10)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              FollowButton(playerId: kid.id, name: kid.name),
              Container(width: 1, height: 20, margin: const EdgeInsets.symmetric(horizontal: 6), color: Colors.white.withValues(alpha: 0.14)),
              IconButton(
                tooltip: 'Partager',
                onPressed: onShare,
                icon: const Icon(Icons.ios_share_rounded, size: 20),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SideLabel extends StatelessWidget {
  const _SideLabel(this.text, {required this.color});
  final String text;
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    decoration: BoxDecoration(
      color: Colors.black.withValues(alpha: 0.18),
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: color.withValues(alpha: 0.18)),
    ),
    child: Text(text, style: type(10, weight: 900, color: color, spacing: 2.0)),
  );
}

class _Fact extends StatelessWidget {
  const _Fact({required this.value, required this.unit, required this.label});

  final String value, unit, label;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text.rich(
        TextSpan(children: [
          TextSpan(text: value, style: display(34, width: 100)),
          TextSpan(text: ' $unit', style: type(15, weight: 800, color: Night.fg.withValues(alpha: 0.9))),
        ]),
      ),
      const SizedBox(height: 2),
      ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 180),
        child: Text(label, style: type(12.5, color: Night.muted, height: 1.3)),
      ),
    ],
  );
}

/// One figure of the relay: cut-out photo, initials when there is none.
/// The one behind is dimmed and smaller.
class _RelayFigure extends StatelessWidget {
  const _RelayFigure({
    super.key,
    required this.id,
    required this.name,
    required this.front,
    required this.width,
    required this.height,
    this.left,
    this.right,
    required this.onTap,
  });

  final int id;
  final String name;
  final bool front;
  final double width, height;
  final double? left, right;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final pictures = Services.of(context).pictures;
    final letters = Center(
      child: Text(f.initials(name), style: display(height * 0.28, width: 62, color: Night.line.withValues(alpha: 0.25))),
    );
    Widget figure = FutureBuilder<Uint8List?>(
      future: pictures.photo(id),
      initialData: pictures.ready(id),
      builder: (_, photo) {
        if (photo.data == null) return letters;
        Widget img = Image.memory(
          photo.data!,
          fit: BoxFit.contain,
          alignment: Alignment.bottomCenter,
          gaplessPlayback: true,
          filterQuality: FilterQuality.high,
          isAntiAlias: true,
          excludeFromSemantics: true,
          errorBuilder: (_, _, _) => letters,
        );
        // Lift low-quality source photos a bit: smoother scaling + brighter/cleaner light.
        img = ColorFiltered(
          colorFilter: const ColorFilter.matrix(<double>[
            1.08, 0, 0, 0, 10,
            0, 1.08, 0, 0, 10,
            0, 0, 1.08, 0, 10,
            0, 0, 0, 1, 0,
          ]),
          child: img,
        );
        img = ShaderMask(
          blendMode: BlendMode.dstIn,
          shaderCallback: (rect) => const RadialGradient(
            center: Alignment(0, -0.08),
            radius: 0.95,
            colors: [Colors.white, Colors.white, Color(0xE6FFFFFF), Colors.transparent],
            stops: [0.0, 0.62, 0.82, 1.0],
          ).createShader(rect),
          child: img,
        );
        return img;
      },
    );
    if (!front) {
      figure = Opacity(
        opacity: 0.55,
        child: ColorFiltered(
          colorFilter: ColorFilter.mode(Colors.black.withValues(alpha: 0.25), BlendMode.darken),
          child: figure,
        ),
      );
    }
    return Positioned(
      left: left,
      right: right,
      bottom: 0,
      width: width,
      height: height,
      child: Semantics(
        button: true,
        selected: front,
        label: '$name, ${front ? 'devant' : 'derrière'}',
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: AnimatedScale(
            scale: front ? 1 : 0.92,
            duration: const Duration(milliseconds: 360),
            curve: Curves.easeOutCubic,
            alignment: Alignment.bottomCenter,
            child: Column(
              children: [
                Expanded(child: figure),
                // ground shadow
                const SizedBox(
                  height: 10,
                  child: DecoratedBox(decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.all(Radius.elliptical(40, 6)))),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// The shared figures, gesture by gesture.

String _inline(String label) {
  if (label.length < 2) return label;
  final first = label[0], second = label[1];
  if (first == first.toUpperCase() && second == second.toLowerCase()) return first.toLowerCase() + label.substring(1);
  return label;
}

bool _flat(Gap g) => g.mine < 0.05 && g.his < 0.05;

class _Common extends StatelessWidget {
  const _Common({required this.star, required this.heir, required this.strengths});

  final String star;
  final Twin heir;
  final List<String> strengths;

  @override
  Widget build(BuildContext context) {
    final gaps = heir.gaps.where((g) => !_flat(g)).toList()
      ..sort((a, b) {
        final sa = strengths.contains(a.key) ? 0 : 1, sb = strengths.contains(b.key) ? 0 : 1;
        return sa != sb ? sa.compareTo(sb) : a.lost.compareTo(b.lost);
      });
    final shown = gaps.take(5).toList();
    final special = [for (final g in gaps) if (strengths.contains(g.key)) _inline(g.label)];
    final heading = special.isNotEmpty
        ? 'Même force : ${special.take(2).join(' et ')}.'
        : 'Le même jeu, geste par geste.';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 36),
        Text(heading, style: display(27, width: 100)),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(child: Text(star, style: type(13, weight: 700, color: const Color(0xFF7C9BE6)))),
            Expanded(child: Text(heir.player.name, textAlign: TextAlign.right, style: type(13, weight: 700, color: Night.accent))),
          ],
        ),
        const SizedBox(height: 4),
        for (final (i, g) in shown.indexed) _GestureRow(key: ValueKey('${heir.player.id}-${g.key}'), gap: g, order: i),
        const SizedBox(height: 6),
        Text('Par 90 minutes. La longueur dit leur rang parmi les joueurs de leur poste.', style: type(12.5, color: Night.muted, height: 1.35)),
      ],
    );
  }
}

class _GestureRow extends StatelessWidget {
  const _GestureRow({super.key, required this.gap, required this.order});

  final Gap gap;
  final int order;

  @override
  Widget build(BuildContext context) {
    final left = ((gap.minePct ?? 50) / 100).clamp(0.04, 1.0);
    final right = ((gap.hisPct ?? 50) / 100).clamp(0.04, 1.0);
    Widget bar(double fraction, Color color, Alignment alignment) => Expanded(
      child: Align(
        alignment: alignment,
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: calm(context) ? fraction : 0, end: fraction),
          duration: Duration(milliseconds: calm(context) ? 0 : 500 + order * 70),
          curve: Curves.easeOutCubic,
          builder: (_, width, _) => FractionallySizedBox(
            widthFactor: width.clamp(0.04, 1.0),
            child: Container(height: 12, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(6))),
          ),
        ),
      ),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          Expanded(
            child: Row(
              children: [
                Text(f.decimal(gap.mine, 1), style: display(19, width: 100)),
                const SizedBox(width: 8),
                bar(left, const Color(0xFF7C9BE6), Alignment.centerRight),
              ],
            ),
          ),
          SizedBox(
            width: 96,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              child: Text(gap.label, textAlign: TextAlign.center, maxLines: 2, style: type(12.5, weight: 600, height: 1.2)),
            ),
          ),
          Expanded(
            child: Row(
              children: [
                bar(right, Night.accent, Alignment.centerLeft),
                const SizedBox(width: 8),
                Text(f.decimal(gap.his, 1), style: display(19, width: 100)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Other heirs, and even younger models.

class _HeirCard extends StatelessWidget {
  const _HeirCard({required this.heir, required this.selected, required this.onTap});

  final Twin heir;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = heir.player;
    return Semantics(
      button: true,
      selected: selected,
      label: '${p.name}, ${p.age ?? 0} ans, ${heir.score.round()} % en commun',
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: SizedBox(
          width: 136,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              SizedBox(
                height: 136,
                child: Stack(
                  alignment: Alignment.bottomCenter,
                  children: [
                    Container(
                      width: 90, height: 28, margin: const EdgeInsets.only(bottom: 6),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: selected ? Night.accent : Night.line.withValues(alpha: 0.3), width: selected ? 2 : 1.5),
                      ),
                    ),
                    CutOut(face: (id: p.id, name: p.name), size: 124),
                  ],
                ),
              ),
              Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: display(17, width: 80, color: selected ? Night.accent : Night.fg)),
              const SizedBox(height: 2),
              Text('${p.age ?? 0} ans, ${heir.score.round()} % en commun', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(11.5, color: Night.muted)),
            ],
          ),
        ),
      ),
    );
  }
}

class _Kids extends StatelessWidget {
  const _Kids({required this.kids, required this.star});

  final List<Talent> kids;
  final String star;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 40),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Encore plus jeunes : ${f.plural(kids.length, 'ado')} dont le modèle le plus proche est $star', style: display(23, width: 100)),
        const SizedBox(height: 12),
        Wrap(
          spacing: 18,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.end,
          children: [
            for (final k in kids.take(6))
              Wrap(
                crossAxisAlignment: WrapCrossAlignment.end,
                children: [
                  InkWell(
                    onTap: () => context.push('/joueurs/${k.player.id}'),
                    child: Text(k.player.name, style: display(24, width: 100)),
                  ),
                  const SizedBox(width: 6),
                  Text('${k.age} ans, ${k.player.club ?? ''}', style: type(12.5, color: Night.muted)),
                ],
              ),
          ],
        ),
      ],
    ),
  );
}
