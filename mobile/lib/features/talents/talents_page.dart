import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'deck.dart';

const ages = [16, 17, 18, 19, 20, 21];

/// "One to watch": young players of the season, one poster at a time. Right follows him, left passes.
class TalentsPage extends StatefulWidget {
  const TalentsPage({super.key});

  @override
  State<TalentsPage> createState() => _TalentsPageState();
}

class _TalentsPageState extends State<TalentsPage> {
  final _deck = DeckController();
  int _age = 18;
  bool _asList = false;
  List<Talent>? _all;
  int _at = 0;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final age = _age;
    setState(() {
      _all = null;
      _error = null;
      _at = 0;
    });
    try {
      final api = Services.of(context).api, page = await api.kept<Json>('/talents', query: {'minAge': age, 'maxAge': age, 'minMinutes': age < 18 ? 1 : 180, 'limit': 40});
      api.pocket?.know(page['talents'] as List);
      if (!mounted || age != _age) return;
      setState(() {
        _all = [for (final t in page['talents'] as List) Talent.fromJson(t as Json)];
        if (page['season'] == null) _error = 'La saison en cours n’est pas encore chargée sur le serveur.';
      });
    } on ApiError catch (e) {
      if (mounted && age == _age) setState(() => _error = e.message);
    }
  }

  Future<void> _thrown(Talent talent, bool kept) async {
    setState(() => _at++);
    if (!kept) return;
    final list = Services.of(context).watchlist;
    if (await attempt(context, () => list.follow(talent.player.id)) && mounted) {
      // short: the next card is already under the finger
      toast(context, '${talent.player.name} est suivi.', duration: const Duration(milliseconds: 1400));
    }
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    bottom: false,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(18, 10, 18, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(child: StretchTitle('One to watch', size: 30, maxLines: 1)),
              IconButton(
                tooltip: 'Chercher un joueur',
                onPressed: () => context.go('/joueurs'),
                icon: const Icon(Icons.search_rounded, color: Night.fg),
              ),
              IconButton(
                tooltip: 'La relève',
                onPressed: () => context.push('/releve'),
                icon: const Icon(Icons.auto_awesome_rounded, color: Night.accent),
              ),
              IconButton(
                tooltip: _asList ? 'Voir en cartes' : 'Voir en liste',
                onPressed: () => setState(() => _asList = !_asList),
                icon: Icon(_asList ? Icons.style_rounded : Icons.view_list_rounded, color: Night.fg),
              ),
              const SizedBox(width: 50), // the account button of the shell
            ],
          ),
          const SizedBox(height: 10),
          AgeDial(
            value: _age,
            onChanged: (age) {
              _age = age;
              _load();
            },
          ),
          const SizedBox(height: 14),
          Expanded(child: _body()),
        ],
      ),
    ),
  );

  Widget _body() {
    final all = _all;
    if (_error != null) return Empty(title: 'Rien n’est arrivé', text: _error!, action: OutlinedButton(onPressed: _load, child: const Text('Réessayer')));
    if (all == null) return const Center(child: CircularProgressIndicator(color: Night.accent, semanticsLabel: 'Chargement'));
    if (_asList) {
      return ListView.separated(
        padding: EdgeInsets.zero,
        itemCount: all.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (context, i) => TalentRow(talent: all[i], rank: i + 1),
      );
    }
    final left = all.sublist(_at);
    if (left.isEmpty) {
      return Empty(
        title: 'Vous les avez tous vus',
        text: 'Ceux que vous suivez sont dans l’onglet Suivis.',
        action: Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            FilledButton(onPressed: () => context.go('/suivis'), child: const Text('Voir mes suivis')),
            OutlinedButton(onPressed: () => setState(() => _at = 0), child: const Text('Recommencer')),
          ],
        ),
      );
    }
    return Column(
      children: [
        Expanded(
          child: Deck(
            controller: _deck,
            length: left.length,
            onThrow: (i, kept) => _thrown(left[i], kept),
            builder: (context, i, front) => TalentCard(key: ValueKey(left[i].player.id), talent: left[i], rank: _at + i + 1, front: front),
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            _round(Icons.close_rounded, 'Passer ${left.first.player.name}', Night.raised, Night.fg, () => _deck.fling(keep: false)),
            const SizedBox(width: 12),
            Expanded(
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(backgroundColor: Night.bg, minimumSize: const Size(0, 60)),
                onPressed: () => context.push('/joueurs/${left.first.player.id}'),
                child: const Text('Ouvrir sa fiche'),
              ),
            ),
            const SizedBox(width: 12),
            _round(null, 'Suivre ${left.first.player.name}', Night.accent, Night.bg, () => _deck.fling(keep: true)),
          ],
        ),
      ],
    );
  }

  Widget _round(IconData? icon, String label, Color background, Color foreground, VoidCallback action) => IconButton(
    tooltip: label,
    onPressed: action,
    style: IconButton.styleFrom(backgroundColor: background, fixedSize: const Size(60, 60)),
    icon: icon == null ? ShirtIcon(color: foreground, size: 30) : Icon(icon, color: foreground, size: 30),
  );
}

/// The age limit: slide the thumb along the ages, or tap one.
class AgeDial extends StatefulWidget {
  const AgeDial({super.key, required this.value, required this.onChanged});

  final int value;
  final ValueChanged<int> onChanged;

  @override
  State<AgeDial> createState() => _AgeDialState();
}

class _AgeDialState extends State<AgeDial> {
  late int _shown = widget.value;

  void _slide(double x, double width) {
    final age = ages[(x / width * ages.length).floor().clamp(0, ages.length - 1)];
    if (age == _shown) return;
    HapticFeedback.selectionClick();
    setState(() => _shown = age);
  }

  void _commit() {
    if (_shown != widget.value) widget.onChanged(_shown);
  }

  void _step(int by) {
    _shown = (_shown + by).clamp(ages.first, ages.last);
    _commit();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    slider: true,
    label: 'Âge',
    value: '$_shown ans',
    increasedValue: '${(_shown + 1).clamp(ages.first, ages.last)} ans',
    decreasedValue: '${(_shown - 1).clamp(ages.first, ages.last)} ans',
    onIncrease: () => _step(1),
    onDecrease: () => _step(-1),
    excludeSemantics: true,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _dial(),
        const SizedBox(height: 7),
        Text('Joueurs de $_shown ans', style: type(14.5, weight: 600, color: Night.muted)),
      ],
    ),
  );

  Widget _dial() => LayoutBuilder(
    builder: (context, box) => GestureDetector(
      onTapDown: (e) => _slide(e.localPosition.dx, box.maxWidth),
      onTapUp: (_) => _commit(),
      onHorizontalDragUpdate: (e) => _slide(e.localPosition.dx, box.maxWidth),
      onHorizontalDragEnd: (_) => _commit(),
      child: Container(
        height: 50,
        decoration: BoxDecoration(color: Night.raised, borderRadius: BorderRadius.circular(25)),
        child: Stack(
          children: [
            AnimatedAlign(
              duration: const Duration(milliseconds: 260),
              curve: Curves.easeOutBack,
              alignment: Alignment(ages.indexOf(_shown) / (ages.length - 1) * 2 - 1, 0),
              child: FractionallySizedBox(
                widthFactor: 1 / ages.length,
                heightFactor: 1,
                child: DecoratedBox(decoration: BoxDecoration(color: Night.accent, borderRadius: BorderRadius.circular(25))),
              ),
            ),
            Row(
              children: [
                for (final age in ages)
                  Expanded(
                    child: Center(child: Text('$age', style: type(19, weight: 860, color: age == _shown ? Night.bg : Night.muted))),
                  ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}

/// What he does better than most, in words.
String reason(Talent t) {
  const lines = {'Attack': 'attaquants', 'Midfield': 'milieux', 'Defender': 'défenseurs'};
  final best = t.figures.where((m) => t.strengths.isNotEmpty && m.key == t.strengths.first).firstOrNull;
  if (best != null) return 'Devant ${best.percentile!.round()} % des ${lines[t.player.position] ?? 'joueurs'} des cinq championnats pour les ${best.label.toLowerCase()}.';
  return 'Il a joué ${t.playingShare.round()} % des minutes de son club.';
}

/// The poster of one talent. The finger uncovers the established player his season looks like.
class TalentCard extends StatelessWidget {
  const TalentCard({super.key, required this.talent, required this.rank, this.front = true});

  final Talent talent;
  final int rank;
  final bool front;

  @override
  Widget build(BuildContext context) {
    final p = talent.player, model = talent.model;
    return ClipRRect(
      borderRadius: BorderRadius.circular(28),
      child: Stack(
        fit: StackFit.expand,
        children: [
          Poster(face: (id: p.id, name: p.name), twin: model == null ? null : (id: model.id, name: model.name), alive: front),
          const IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Color(0xB30B1120), Night.bg], stops: [0.34, 0.66, 1]),
              ),
            ),
          ),
          Positioned(top: 4, right: 18, child: IgnorePointer(child: ExcludeSemantics(child: Text('${talent.age}', style: display(112, color: Night.fg, width: 90))))),
          Positioned(
            top: 18, left: 18,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(color: Night.bg, borderRadius: BorderRadius.circular(20)),
                child: Padding(padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7), child: Text('n° $rank', style: type(14, weight: 760))),
              ),
            ),
          ),
          Positioned(
            left: 20, right: 20, bottom: 20,
            child: IgnorePointer(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  StretchTitle(p.name, size: 42, maxLines: 2),
                  const SizedBox(height: 8),
                  Text([f.role(p.role), '${talent.age} ans', ?p.club].join(', '), style: type(16, weight: 600)),
                  const SizedBox(height: 10),
                  Text(reason(talent), style: type(15, color: Night.fg, height: 1.4)),
                  if (model != null)
                    Text.rich(
                      TextSpan(text: 'Cette saison, son aîné le plus proche est ', children: [TextSpan(text: model.name, style: type(15, weight: 800, color: Night.accent)), const TextSpan(text: '.')]),
                      style: type(15, height: 1.4),
                    ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      _figure(f.thousands(talent.minutes), 'minutes'),
                      _figure('${talent.goals}', talent.goals < 2 ? 'but' : 'buts'),
                      _figure('${talent.assists}', talent.assists < 2 ? 'passe' : 'passes'),
                      _figure('${talent.score.round()}', 'sur 100'),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _figure(String value, String label) => Expanded(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [Text(value, style: display(24, width: 95)), Text(label, style: type(12.5, color: Night.muted))],
    ),
  );
}

class TalentRow extends StatelessWidget {
  const TalentRow({super.key, required this.talent, required this.rank});

  final Talent talent;
  final int rank;

  @override
  Widget build(BuildContext context) {
    final p = talent.player;
    return Panel(
      padding: const EdgeInsets.all(12),
      onTap: () => context.push('/joueurs/${p.id}'),
      child: Row(
        children: [
          SizedBox(width: 30, child: Text('$rank', style: type(15, weight: 800, color: Night.muted))),
          Avatar(face: (id: p.id, name: p.name), size: 52),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(p.name, style: type(17, weight: 780)),
                Text(['${talent.age} ans', ?p.club].join(', '), style: type(13.5, color: Night.muted)),
              ],
            ),
          ),
          Text('${talent.score.round()}', style: display(26, color: Night.accent, width: 90)),
        ],
      ),
    );
  }
}
