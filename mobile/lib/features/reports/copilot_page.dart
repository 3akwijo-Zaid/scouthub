import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'player_card.dart';
import 'report_form.dart';
import 'reports.dart';

const _examples = [
  'Quels joueurs sont décrits comme en progression ?',
  'Quelles limites reviennent le plus souvent ?',
  'Quels joueurs ont été vus plusieurs fois ?',
];
const _followUps = [
  'Quelles limites sont citées pour ces joueurs ?',
  'Quels passages parlent de la vitesse ou du duel ?',
  'Quels joueurs sont à revoir en priorité ?',
];
const _threadsKey = 'scouthub.copilot.threads.v1';
const _savedKey = 'scouthub.copilot.questions.v1';

String _errorText(Object error, String fallback) {
  if (error is! ApiError) return fallback;
  if (error.offline) return 'Le serveur est injoignable. Vérifiez votre connexion.';
  final known = error.message == 'Une erreur inattendue est survenue.' ? '' : error.message;
  if (error.status == 503) {
    return '${known.isEmpty ? fallback : known} Le service de rédaction (modèle) est peut-être arrêté : prévenez l’administrateur.';
  }
  return known.isEmpty ? fallback : known;
}

class _Message {
  const _Message({required this.q, required this.a, this.players = const []});

  factory _Message.fromJson(Json j) => _Message(
    q: j['q'] as String,
    a: CopilotAnswer.fromJson(j['a'] as Json),
    players: [for (final p in j['players'] as List? ?? const []) Player.fromJson(p as Json)],
  );

  final String q;
  final CopilotAnswer a;

  /// Players the question was about, found in the index when it was asked.
  final List<Player> players;

  Json toJson() => {
    'q': q,
    'players': [
      for (final p in players)
        {'id': p.id, 'name': p.name, 'position': p.position, 'subPosition': p.subPosition, 'club': p.club, 'age': p.age},
    ],
    'a': {
      'answer': a.answer,
      'sources': [
        for (final s in a.sources)
          {'rank': s.rank, 'reportId': s.reportId, 'title': s.title, 'playerId': s.playerId, 'score': s.score, 'excerpt': s.excerpt},
      ],
    },
  };
}

class _Thread {
  const _Thread({required this.id, required this.title, required this.createdAt, required this.messages});

  factory _Thread.fromJson(Json j) => _Thread(
    id: j['id'] as String,
    title: j['title'] as String? ?? '',
    createdAt: DateTime.tryParse(j['createdAt'] as String? ?? '') ?? DateTime.now(),
    messages: [for (final m in j['messages'] as List? ?? const []) _Message.fromJson(m as Json)],
  );

  final String id, title;
  final DateTime createdAt;
  final List<_Message> messages;

  Json toJson() => {'id': id, 'title': title, 'createdAt': createdAt.toIso8601String(), 'messages': [for (final m in messages) m.toJson()]};
}

List<_Thread> _readThreads(String? raw) {
  if (raw == null) return [];
  try {
    final decoded = jsonDecode(raw);
    if (decoded is! List) return [];
    return [for (final t in decoded.take(20)) _Thread.fromJson(t as Json)];
  } catch (_) {
    return [];
  }
}

List<String> _readSaved(String? raw) {
  if (raw == null) return [];
  try {
    final decoded = jsonDecode(raw);
    return decoded is List ? [for (final s in decoded) if (s is String) s] : [];
  } catch (_) {
    return [];
  }
}

/// Scout Copilot, chat-first: the conversation is the page, the report library lives in a
/// sheet, and reports can be read, written and edited. Mirrors web/src/features/copilot/CopilotPage.tsx.
class CopilotPage extends StatefulWidget {
  const CopilotPage({super.key, this.reports = false, this.reportId, this.write = false, this.playerId, this.modele, this.editingId});

  /// URL parameters, like on the site: ?rapports=1, ?rapport=3, ?ecrire=1&player=12&modele=analyse, ?ecrire=1&modifier=3.
  final bool reports, write;
  final int? reportId, playerId, editingId;
  final String? modele;

  @override
  State<CopilotPage> createState() => _CopilotPageState();
}

class _CopilotPageState extends State<CopilotPage> {
  final _question = TextEditingController();
  final _scroll = ScrollController();
  SharedPreferences? _prefs;
  int? _reportCount;
  String _countError = '';
  final _threads = <_Thread>[];
  String? _threadId;
  final _saved = <String>[];
  var _asking = false;
  String _askError = '';
  CopilotProvider? _provider;
  var _switching = false;
  var _handledParams = false;

  ApiClient get _api => Services.of(context).api;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadStorage();
      _refreshCount();
      _loadProvider();
      _handleParams();
    });
  }

  @override
  void didUpdateWidget(CopilotPage old) {
    super.didUpdateWidget(old);
    final changed = old.reportId != widget.reportId ||
        old.reports != widget.reports ||
        old.write != widget.write ||
        old.playerId != widget.playerId ||
        old.modele != widget.modele ||
        old.editingId != widget.editingId;
    if (changed) {
      _handledParams = false;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _handleParams();
      });
    }
  }

  @override
  void dispose() {
    _question.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadStorage() async {
    final prefs = await SharedPreferences.getInstance();
    _prefs = prefs;
    if (!mounted) return;
    setState(() {
      _threads
        ..clear()
        ..addAll(_readThreads(prefs.getString(_threadsKey)));
      _saved
        ..clear()
        ..addAll(_readSaved(prefs.getString(_savedKey)));
    });
  }

  void _writeThreads() {
    unawaited(_prefs?.setString(_threadsKey, jsonEncode([for (final t in _threads.take(20)) t.toJson()])));
  }

  void _writeSaved() {
    unawaited(_prefs?.setString(_savedKey, jsonEncode(_saved)));
  }

  Future<void> _loadProvider() async {
    try {
      final p = await getCopilotProvider(_api);
      if (mounted) setState(() => _provider = p);
    } catch (_) {}
  }

  Future<void> _toggleProvider() async {
    final p = _provider;
    if (p == null || _switching) return;
    final next = p.provider == 'groq' ? 'ollama' : 'groq';
    setState(() => _switching = true);
    try {
      final updated = await setCopilotProvider(_api, next);
      if (mounted) setState(() => _provider = updated);
    } catch (e) {
      if (mounted) toast(context, _errorText(e, 'Le fournisseur n’a pas pu être changé.'));
    } finally {
      if (mounted) setState(() => _switching = false);
    }
  }

  Future<void> _refreshCount() async {
    if (mounted) setState(() => _countError = '');
    try {
      final page = await listReports(_api, size: recentReportsSize);
      if (mounted) setState(() => _reportCount = page.totalItems);
    } on ApiError catch (e) {
      if (mounted) setState(() => _countError = _errorText(e, 'Les rapports n’ont pas pu être chargés.'));
    }
  }

  _Thread? get _thread => _threads.where((t) => t.id == _threadId).firstOrNull;

  void _toEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients) return;
      _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 280), curve: Curves.easeOutCubic);
    });
  }

  Future<void> _ask(String raw) async {
    final clean = raw.trim();
    if (clean.isEmpty || _asking) return;
    setState(() {
      _asking = true;
      _askError = '';
    });
    try {
      final playersFuture = playersInQuestion(_api, clean).catchError((_) => <Player>[]);
      final players = await playersFuture;
      final answerFuture = askCopilot(_api, question: clean, playerId: players.isNotEmpty ? players.first.id : null);
      final answer = await answerFuture;
      if (!mounted) return;
      final existing = _thread;
      final id = existing?.id ?? 't${DateTime.now().microsecondsSinceEpoch}';
      final title = existing != null && existing.messages.isNotEmpty ? existing.title : (clean.length <= 60 ? clean : clean.substring(0, 60));
      final next = _Thread(
        id: id,
        title: title,
        createdAt: existing?.createdAt ?? DateTime.now(),
        messages: [...?existing?.messages, _Message(q: clean, a: answer, players: players)],
      );
      setState(() {
        _threads
          ..removeWhere((t) => t.id == id)
          ..insert(0, next);
        if (_threads.length > 20) _threads.removeRange(20, _threads.length);
        _threadId = id;
        _question.clear();
        _asking = false;
      });
      _writeThreads();
      _toEnd();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _asking = false;
        _askError = _errorText(e, 'La question n’a pas pu être traitée.');
      });
    }
  }

  void _newThread() {
    setState(() {
      _threadId = null;
      _askError = '';
      _question.clear();
    });
  }

  void _deleteThread(_Thread thread) {
    final before = [..._threads];
    setState(() {
      _threads.removeWhere((t) => t.id == thread.id);
      if (_threadId == thread.id) _threadId = null;
    });
    _writeThreads();
    ScaffoldMessenger.maybeOf(context)
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: const Text('Conversation supprimée.'),
          action: SnackBarAction(
            label: 'Annuler',
            onPressed: () {
              if (!mounted) return;
              setState(() {
                _threads
                  ..clear()
                  ..addAll(before);
              });
              _writeThreads();
            },
          ),
        ),
      );
  }

  void _saveQuestion() {
    final text = _question.text.trim();
    if (text.isEmpty || _saved.contains(text)) return;
    setState(() {
      _saved
        ..remove(text)
        ..insert(0, text);
      if (_saved.length > 12) _saved.removeRange(12, _saved.length);
    });
    _writeSaved();
    toast(context, 'Question enregistrée.');
  }

  void _removeSaved(String text) {
    setState(() => _saved.remove(text));
    _writeSaved();
  }

  void _handleParams() {
    if (_handledParams) return;
    _handledParams = true;
    final w = widget;
    if (w.reportId != null) {
      _openReport(w.reportId!);
    } else if (w.reports) {
      _showLibrary();
    }
    if (w.write) {
      _write(playerId: w.playerId, modele: w.modele, editingId: w.editingId);
    }
  }

  Future<void> _write({int? playerId, String? modele, int? editingId}) async {
    ReportDetail? editing;
    if (editingId != null) {
      try {
        editing = await getReport(_api, editingId);
      } on ApiError catch (e) {
        if (mounted) toast(context, _errorText(e, 'Le rapport n’a pas pu être chargé.'));
        return;
      }
    }
    if (!mounted) return;
    final created = await showReportForm(context, playerId: playerId ?? editing?.playerId, editing: editing, modele: modele);
    if (created != null && mounted) {
      toast(context, editingId != null ? 'Rapport mis à jour et ré-indexé.' : 'Rapport enregistré. Copilot peut maintenant le citer.');
      await _refreshCount();
    }
  }

  Future<void> _openReport(int id) async {
    await context.push('/rapports/$id');
    if (mounted) await _refreshCount();
  }

  Future<void> _showLibrary() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      useRootNavigator: true,
      backgroundColor: Night.surface,
      builder: (_) => _ReportsSheet(onOpenReport: _openReport),
    );
  }

  @override
  Widget build(BuildContext context) {
    final empty = _reportCount == 0 && _countError.isEmpty;
    final loading = _reportCount == null && _countError.isEmpty;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        leading: context.canPop()
            ? IconButton(tooltip: 'Retour', icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop())
            : null,
        title: const Text('Copilot'),
      ),
      body: SafeArea(
        top: false,
        child: empty
            ? Empty(
                title: 'Aucun rapport à interroger',
                text: _countError.isEmpty ? 'Écrivez une première observation : Copilot pourra ensuite y répondre.' : _countError,
                action: FilledButton(onPressed: _write, child: const Text('Écrire un rapport')),
              )
            : loading
            ? const Center(child: CircularProgressIndicator(color: Night.accent, semanticsLabel: 'Chargement des rapports'))
            : _chat(context),
      ),
    );
  }

  Widget _chat(BuildContext context) {
    final thread = _thread;
    final messages = thread?.messages ?? const <_Message>[];
    final asking = _asking;
    return Column(
      children: [
        Expanded(
          child: ListView(
            controller: _scroll,
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: _showLibrary,
                    icon: const Icon(Icons.library_books_rounded, size: 17),
                    label: Text('Rapports${(_reportCount ?? 0) > 0 ? ' (${f.thousands(_reportCount!)})' : ''}'),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14), textStyle: type(13, weight: 700)),
                  ),
                  OutlinedButton.icon(
                    onPressed: _write,
                    icon: const Icon(Icons.edit_note_rounded, size: 18),
                    label: const Text('Écrire un rapport'),
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14), textStyle: type(13, weight: 700)),
                  ),
                  if (_provider != null)
                    OutlinedButton.icon(
                      onPressed: _switching || (_provider!.provider != 'groq' && !_provider!.groqAvailable) ? null : _toggleProvider,
                      icon: Icon(_provider!.provider == 'groq' ? Icons.bolt_rounded : Icons.memory_rounded, size: 18),
                      label: Text(_switching ? '…' : (_provider!.provider == 'groq' ? 'IA : Groq' : 'IA : Local')),
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14), textStyle: type(13, weight: 700)),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'Posez une question : il répond uniquement avec ce que vos scouts ont écrit, cite les passages et garde vos conversations.',
                style: type(13.5, color: Night.muted, height: 1.4),
              ),
              if (_threads.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    ActionChip(
                      label: const Text('+ Nouvelle'),
                      onPressed: _newThread,
                      labelStyle: type(12.5, weight: 700, color: Night.muted),
                      backgroundColor: Colors.transparent,
                      side: BorderSide(color: Night.line.withValues(alpha: 0.5)),
                      shape: const StadiumBorder(),
                      visualDensity: VisualDensity.compact,
                    ),
                    for (final t in _threads) _ThreadChip(thread: t, selected: t.id == _threadId, onTap: () {
                      setState(() {
                        _threadId = t.id;
                        _askError = '';
                      });
                      _toEnd();
                    }, onDelete: () => _deleteThread(t)),
                  ],
                ),
              ],
              if (messages.isEmpty && !asking) ...[
                const SizedBox(height: 22),
                Text('ESSAYEZ DE DEMANDER', style: type(11.5, weight: 800, color: Night.muted, spacing: 1.2)),
                const SizedBox(height: 10),
                for (final t in _examples) _PromptTile(text: t, onTap: () => _ask(t)),
                if (_saved.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text('Vos questions :', style: type(12.5, color: Night.muted)),
                      for (final s in _saved)
                        InputChip(
                          label: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 220), child: Text(s, maxLines: 1, overflow: TextOverflow.ellipsis)),
                          onPressed: () => _ask(s),
                          onDeleted: () => _removeSaved(s),
                          deleteIcon: const Icon(Icons.close_rounded, size: 14),
                          labelStyle: type(12.5, color: Night.fg),
                          backgroundColor: Night.mist,
                          side: BorderSide.none,
                          shape: const StadiumBorder(),
                          visualDensity: VisualDensity.compact,
                        ),
                    ],
                  ),
                ],
              ],
              for (final m in messages) _AnswerBlock(message: m, onAsk: _ask, onOpen: _openReport),
              if (asking) ...[
                const SizedBox(height: 22),
                Row(
                  children: [
                    const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Night.accent)),
                    const SizedBox(width: 10),
                    Expanded(child: Text('Lecture des rapports et rédaction de la réponse…', style: type(13, color: Night.muted))),
                  ],
                ),
              ],
              if (_askError.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 16), child: _Alert(_askError)),
              if (_countError.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: _Alert(_countError)),
            ],
          ),
        ),
        _composer(context, messages.isNotEmpty),
      ],
    );
  }

  Widget _composer(BuildContext context, bool hasMessages) {
    final text = _question.text.trim();
    final canSave = text.isNotEmpty && !_saved.contains(text);
    return Container(
      margin: const EdgeInsets.fromLTRB(18, 4, 18, 10),
      padding: const EdgeInsets.fromLTRB(14, 8, 10, 8),
      decoration: BoxDecoration(
        color: Night.surface.withValues(alpha: 0.96),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: Night.line.withValues(alpha: 0.3)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(
            controller: _question,
            minLines: 1,
            maxLines: 3,
            maxLength: 2000,
            onChanged: (_) => setState(() {}),
            style: type(15, height: 1.4),
            decoration: InputDecoration(
              hintText: hasMessages ? 'Poser une question de suivi…' : 'Posez votre question sur les rapports…',
              filled: false,
              border: InputBorder.none,
              enabledBorder: InputBorder.none,
              focusedBorder: InputBorder.none,
              contentPadding: const EdgeInsets.symmetric(vertical: 6),
              counterText: '',
            ),
          ),
          Row(
            children: [
              if (canSave)
                TextButton(
                  onPressed: _saveQuestion,
                  style: TextButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 10), textStyle: type(13, weight: 700)),
                  child: const Text('Enregistrer'),
                ),
              const Spacer(),
              FilledButton(
                onPressed: _asking || text.isEmpty ? null : () => _ask(_question.text),
                style: FilledButton.styleFrom(minimumSize: const Size(0, 42), padding: const EdgeInsets.symmetric(horizontal: 18), textStyle: type(14, weight: 760)),
                child: Text(_asking ? 'Réflexion…' : 'Demander'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ThreadChip extends StatelessWidget {
  const _ThreadChip({required this.thread, required this.selected, required this.onTap, required this.onDelete});

  final _Thread thread;
  final bool selected;
  final VoidCallback onTap, onDelete;

  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(color: selected ? Night.accent : Night.mist, borderRadius: BorderRadius.circular(20)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 6, 8),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 150),
              child: Text(thread.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(12.5, weight: 700, color: selected ? Night.bg : Night.fg)),
            ),
          ),
        ),
        InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: onDelete,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(2, 8, 8, 8),
            child: Icon(Icons.close_rounded, size: 13, color: selected ? Night.bg : Night.muted),
          ),
        ),
      ],
    ),
  );
}

class _PromptTile extends StatelessWidget {
  const _PromptTile({required this.text, required this.onTap});

  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Panel(
      color: Night.surface,
      padding: const EdgeInsets.fromLTRB(14, 13, 14, 13),
      onTap: onTap,
      child: Text(text, style: type(14, weight: 600, height: 1.35, color: Night.fg.withValues(alpha: 0.9))),
    ),
  );
}

class _Alert extends StatelessWidget {
  const _Alert(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
    decoration: BoxDecoration(
      color: Night.down.withValues(alpha: 0.12),
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: Night.down.withValues(alpha: 0.4)),
    ),
    child: Text(text, style: type(13.5, color: Night.fg.withValues(alpha: 0.92), height: 1.4)),
  );
}

class _AnswerBlock extends StatefulWidget {
  const _AnswerBlock({required this.message, required this.onAsk, required this.onOpen});

  final _Message message;
  final ValueChanged<String> onAsk;
  final ValueChanged<int> onOpen;

  @override
  State<_AnswerBlock> createState() => _AnswerBlockState();
}

class _AnswerBlockState extends State<_AnswerBlock> {
  int? _expanded;

  @override
  Widget build(BuildContext context) {
    final m = widget.message;
    final sources = m.a.sources;
    final expanded = _expanded == null ? null : sources.where((s) => s.rank == _expanded).firstOrNull;
    final spans = <InlineSpan>[];
    var at = 0;
    for (final match in RegExp(r'\[\d+\]').allMatches(m.a.answer)) {
      if (match.start > at) spans.add(TextSpan(text: m.a.answer.substring(at, match.start)));
      final rank = int.tryParse(match.group(0)!.substring(1, match.group(0)!.length - 1));
      final src = rank == null ? null : sources.where((s) => s.rank == rank).firstOrNull;
      if (src == null) {
        spans.add(TextSpan(text: match.group(0)));
      } else {
        final on = _expanded == rank;
        spans.add(
          WidgetSpan(
            alignment: PlaceholderAlignment.middle,
            child: GestureDetector(
              onTap: () => setState(() => _expanded = on ? null : rank),
              child: Container(
                margin: const EdgeInsets.symmetric(horizontal: 2),
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                decoration: BoxDecoration(color: on ? Night.accent : Night.accent.withValues(alpha: 0.2), borderRadius: BorderRadius.circular(4)),
                child: Text('[${src.rank}]', style: type(11.5, weight: 800, color: on ? Night.bg : Night.accent)),
              ),
            ),
          ),
        );
      }
      at = match.end;
    }
    if (at < m.a.answer.length) spans.add(TextSpan(text: m.a.answer.substring(at)));

    return Padding(
      padding: const EdgeInsets.only(top: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: Container(
              constraints: const BoxConstraints(maxWidth: 320),
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
              decoration: const BoxDecoration(
                color: Night.raised,
                borderRadius: BorderRadius.only(topLeft: Radius.circular(18), topRight: Radius.circular(18), bottomLeft: Radius.circular(18), bottomRight: Radius.circular(4)),
              ),
              child: Text(m.q, style: type(14.5, weight: 600, height: 1.3)),
            ),
          ),
          if (m.players.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(f.plural(m.players.length, 'Joueur repéré', 'Joueurs repérés').toUpperCase(), style: type(11.5, weight: 800, color: Night.muted, spacing: 1.0)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [for (final p in m.players) SizedBox(width: 240, child: PlayerCard(player: p, compact: true))],
            ),
          ],
          const SizedBox(height: 12),
          Text.rich(TextSpan(style: type(15.5, height: 1.55, color: Night.fg.withValues(alpha: 0.94)), children: spans)),
          if (expanded != null) Padding(padding: const EdgeInsets.only(top: 10), child: _SourceCard(source: expanded, onOpen: widget.onOpen)),
          if (sources.isNotEmpty) ...[
            const SizedBox(height: 18),
            Text(f.plural(sources.length, 'passage cité', 'passages cités').toUpperCase(), style: type(11.5, weight: 800, color: Night.muted, spacing: 1.0)),
            const SizedBox(height: 8),
            for (final s in sources) Padding(padding: const EdgeInsets.only(bottom: 8), child: _SourceCard(source: s, onOpen: widget.onOpen)),
          ] else
            Padding(
              padding: const EdgeInsets.only(top: 14),
              child: Text('Aucun rapport ne parle de ce sujet. Reformulez la question, ou écrivez une observation.', style: type(13.5, color: Night.muted, height: 1.4)),
            ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text('Continuer :', style: type(12.5, color: Night.muted)),
              for (final f in (sources.isNotEmpty ? _followUps : _examples))
                InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: () => widget.onAsk(f),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                    decoration: BoxDecoration(color: Night.mist, borderRadius: BorderRadius.circular(18)),
                    child: Text(f, style: type(12.5, color: Night.fg)),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _SourceCard extends StatelessWidget {
  const _SourceCard({required this.source, required this.onOpen});

  final CopilotSource source;
  final ValueChanged<int> onOpen;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(12, 11, 12, 11),
    decoration: BoxDecoration(
      color: Night.mist.withValues(alpha: 0.5),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: Night.line.withValues(alpha: 0.2)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: [
            Text('[${source.rank}]', style: display(13, color: Night.accent, width: 100)),
            const SizedBox(width: 8),
            Expanded(
              child: InkWell(
                onTap: () => onOpen(source.reportId),
                child: Text(source.title, style: type(14.5, weight: 700, color: Night.accent, height: 1.25).copyWith(decoration: TextDecoration.underline, decorationColor: Night.accent.withValues(alpha: 0.5))),
              ),
            ),
            const SizedBox(width: 8),
            Text('pertinence ${(source.score * 100).round()} %', style: type(11, color: Night.muted)),
          ],
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 14,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            InkWell(
              onTap: () => onOpen(source.reportId),
              child: Text('Ouvrir le rapport', style: type(12.5, weight: 700, color: Night.accent)),
            ),
          ],
        ),
        if (source.playerId != null) Padding(padding: const EdgeInsets.only(top: 8), child: SourcePlayerCard(id: source.playerId!)),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.only(left: 10),
          decoration: BoxDecoration(border: Border(left: BorderSide(color: Night.accent.withValues(alpha: 0.4), width: 2))),
          child: Text('« ${source.excerpt} »', style: type(14, height: 1.5, color: Night.fg.withValues(alpha: 0.86))),
        ),
      ],
    ),
  );
}

class _ReportsSheet extends StatefulWidget {
  const _ReportsSheet({required this.onOpenReport});

  final Future<void> Function(int id) onOpenReport;

  @override
  State<_ReportsSheet> createState() => _ReportsSheetState();
}

class _ReportsSheetState extends State<_ReportsSheet> {
  final _search = TextEditingController();
  Timer? _debounce;
  List<ReportSummary>? _reports;
  int _total = 0;
  String _error = '';
  String _q = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_reports == null && _error.isEmpty) _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final page = await listReports(Services.of(context).api, q: _q, size: recentReportsSize);
      if (!mounted) return;
      setState(() {
        _reports = page.content;
        _total = page.totalItems;
        _error = '';
      });
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() => _error = _errorText(e, 'Les rapports n’ont pas pu être chargés.'));
    }
  }

  void _typed(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 250), () {
      _q = v.trim();
      setState(() {
        _reports = null;
        _error = '';
      });
      _load();
    });
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    height: MediaQuery.sizeOf(context).height * 0.88,
    child: Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 6, 10, 4),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Rapports', style: display(26)),
                      Text(_total > 0 ? '${f.thousands(_total)} au total' : 'La mémoire du Copilot', style: type(13, color: Night.muted)),
                    ],
                  ),
                ),
                IconButton(tooltip: 'Fermer', onPressed: () => Navigator.of(context).pop(), icon: const Icon(Icons.close_rounded)),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 6, 18, 10),
            child: TextField(
              controller: _search,
              onChanged: _typed,
              decoration: const InputDecoration(hintText: 'Chercher titre ou contenu…', prefixIcon: Icon(Icons.search_rounded)),
            ),
          ),
          const Divider(height: 1),
          Expanded(child: _body()),
        ],
      ),
    ),
  );

  Widget _body() {
    if (_error.isNotEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _Alert(_error),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () {
                  setState(() {
                    _error = '';
                    _reports = null;
                  });
                  _load();
                },
                child: const Text('Réessayer'),
              ),
            ],
          ),
        ),
      );
    }
    final reports = _reports;
    if (reports == null) return const Center(child: CircularProgressIndicator(color: Night.accent));
    if (reports.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(20),
        child: Text(_q.isEmpty ? 'Rien pour l’instant.' : 'Aucun rapport ne correspond.', style: type(14, color: Night.muted)),
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(10, 4, 10, 20),
      itemCount: reports.length + (_total > reports.length ? 1 : 0),
      separatorBuilder: (_, _) => Divider(height: 1, color: Night.line.withValues(alpha: 0.15)),
      itemBuilder: (context, i) {
        if (i == reports.length) {
          return Padding(padding: const EdgeInsets.all(14), child: Text('Les ${reports.length} plus récents.', style: type(12.5, color: Night.muted)));
        }
        final r = reports[i];
        final author = r.authorEmail?.split('@').first;
        return InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: () {
            Navigator.of(context).pop();
            widget.onOpenReport(r.id);
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(15, weight: 700)),
                const SizedBox(height: 3),
                Text(
                  '${f.day(r.updatedAt ?? r.createdAt)}${author == null ? '' : ' · $author'} · ${f.plural(r.chunks, 'passage indexé', 'passages indexés')}',
                  style: type(12.5, color: Night.muted),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
