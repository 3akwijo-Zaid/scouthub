import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

const _lines = [(null, 'Tous'), ('Attack', 'Attaque'), ('Midfield', 'Milieu'), ('Defender', 'Défense'), ('Goalkeeper', 'Gardiens')];

/// Search in the whole base. [onPick] turns it into a picker (choosing the player of an observation).
class PlayerSearch extends StatefulWidget {
  const PlayerSearch({super.key, this.onPick, this.autofocus = false, this.onUnknown});

  final ValueChanged<Player>? onPick;
  final bool autofocus;

  /// Offered when nobody matches: go on with the name as typed.
  final ValueChanged<String>? onUnknown;

  @override
  State<PlayerSearch> createState() => _PlayerSearchState();
}

class _PlayerSearchState extends State<PlayerSearch> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  Timer? _pause;
  String? _line;
  List<Player> _found = [];
  int _total = 0, _run = 0;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _search());
    _scroll.addListener(() {
      if (!_loading && _found.length < _total && _scroll.position.extentAfter < 600) _search(more: true);
    });
  }

  @override
  void dispose() {
    _pause?.cancel();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _search({bool more = false}) async {
    final run = ++_run;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final page = await Services.of(context).api.get<Json>('/players', query: {
        'q': _text.text.trim(), 'position': _line, 'page': more ? _found.length ~/ 30 : 0, 'size': 30, 'sort': 'marketValue', 'direction': 'desc',
      });
      if (!mounted || run != _run) return;
      final players = [for (final p in page['content'] as List) Player.fromJson(p as Json)];
      setState(() {
        _found = more ? [..._found, ...players] : players;
        _total = page['totalItems'] as int;
        _loading = false;
      });
    } on ApiError catch (e) {
      if (mounted && run == _run) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 18),
        child: TextField(
          controller: _text,
          autofocus: widget.autofocus,
          textInputAction: TextInputAction.search,
          decoration: const InputDecoration(hintText: 'Nom d’un joueur', prefixIcon: Icon(Icons.search_rounded, color: Night.muted)),
          onChanged: (_) {
            _pause?.cancel();
            _pause = Timer(const Duration(milliseconds: 280), _search);
          },
          onSubmitted: (_) => _search(),
        ),
      ),
      SizedBox(
        height: 60,
        child: ListView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
          children: [
            for (final (value, label) in _lines)
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(label),
                  selected: _line == value,
                  showCheckmark: false,
                  labelStyle: type(14, weight: 700, color: _line == value ? Night.bg : Night.fg),
                  selectedColor: Night.accent,
                  backgroundColor: Night.raised,
                  side: BorderSide.none,
                  shape: const StadiumBorder(),
                  onSelected: (_) {
                    _line = value;
                    _search();
                  },
                ),
              ),
          ],
        ),
      ),
      Expanded(child: _results()),
    ],
  );

  Widget _results() {
    if (_error != null) return Empty(title: 'La recherche n’a pas abouti', text: _error!, action: OutlinedButton(onPressed: _search, child: const Text('Réessayer')));
    if (_found.isEmpty && _loading) return const Center(child: CircularProgressIndicator(color: Night.accent, semanticsLabel: 'Chargement'));
    if (_found.isEmpty) {
      final name = _text.text.trim(), unknown = widget.onUnknown;
      return Empty(
        title: 'Personne à ce nom',
        text: unknown == null ? 'Vérifiez l’orthographe, ou essayez seulement le nom de famille.' : 'Il n’est pas encore dans la base. Vous pouvez quand même noter ce que vous voyez.',
        action: unknown == null || name.isEmpty ? null : FilledButton(onPressed: () => unknown(name), child: Text('Continuer avec « $name »')),
      );
    }
    return ListView.separated(
      controller: _scroll,
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.fromLTRB(18, 4, 18, 24),
      itemCount: _found.length,
      separatorBuilder: (_, _) => const SizedBox(height: 8),
      itemBuilder: (context, i) => PlayerRow(player: _found[i], onTap: () => widget.onPick == null ? context.push('/joueurs/${_found[i].id}') : widget.onPick!(_found[i])),
    );
  }
}

class PlayerRow extends StatelessWidget {
  const PlayerRow({super.key, required this.player, required this.onTap});

  final Player player;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.all(11),
    onTap: onTap,
    child: Row(
      children: [
        Avatar(face: (id: player.id, name: player.name), size: 50),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(player.name, style: type(17, weight: 760)),
              Text(
                [if (player.role != null) f.role(player.role), ?player.club, if (player.age != null) '${player.age} ans'].join(', '),
                style: type(13.5, color: Night.muted, height: 1.35),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        if (player.marketValue != null) Text(f.money(player.marketValue), style: type(14, weight: 760)),
      ],
    ),
  );
}

class PlayersPage extends StatelessWidget {
  const PlayersPage({super.key});

  @override
  Widget build(BuildContext context) => const SafeArea(
    bottom: false,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [Padding(padding: EdgeInsets.fromLTRB(18, 10, 18, 14), child: StretchTitle('Joueurs', size: 34)), Expanded(child: PlayerSearch())],
    ),
  );
}
