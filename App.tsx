
import React, { useState, useRef } from 'react';
import { BookOpen, Upload, FileText, Sparkles, RefreshCcw, ChevronLeft, ChevronRight, Share2, Link as LinkIcon, Plus, Trash2, ExternalLink, MousePointer2, X } from 'lucide-react';
import { convertPdfToImages, extractFirstPageText } from './services/pdfEngine';
import { analyzeMagazineContent } from './services/geminiService';
import { AppState, FlipbookPage, Hotspot, HotspotArea } from './types';
import HTMLFlipBook from 'react-pageflip';

// --- Sub-components ---

interface PageProps {
  imageUrl: string;
  number: number;
  hotspots?: Hotspot[];
  isEditMode: boolean;
}

const Page = React.forwardRef<HTMLDivElement, PageProps>((props, ref) => {
  const { imageUrl, number, hotspots, isEditMode } = props;

  const renderHotspot = (hotspot: Hotspot, index: number) => {
    let style = "absolute z-10 cursor-pointer transition-all ";
    if (hotspot.area === 'full') style += "inset-0 bg-indigo-500/10 hover:bg-indigo-500/20";
    else if (hotspot.area === 'left') style += "inset-y-0 left-0 w-1/2 bg-blue-500/10 hover:bg-blue-500/20";
    else if (hotspot.area === 'right') style += "inset-y-0 right-0 w-1/2 bg-emerald-500/10 hover:bg-emerald-500/20";
    else if (hotspot.area === 'top') style += "inset-x-0 top-0 h-1/2 bg-orange-500/10 hover:bg-orange-500/20";
    else if (hotspot.area === 'bottom') style += "inset-x-0 bottom-0 h-1/2 bg-purple-500/10 hover:bg-purple-500/20";

    if (isEditMode) {
      return (
        <div key={index} className={style + " border-2 border-dashed border-white/50 flex items-center justify-center"}>
          <div className="bg-white/90 p-1 rounded shadow-sm">
             <LinkIcon size={12} className="text-indigo-600" />
          </div>
        </div>
      );
    }

    return (
      <a
        key={index}
        href={hotspot.url}
        target="_blank"
        rel="noopener noreferrer"
        className={style}
        title={hotspot.url}
        onClick={(e) => e.stopPropagation()}
      />
    );
  };

  return (
    <div className="bg-white shadow-2xl flex flex-col h-full overflow-hidden relative" ref={ref}>
      <img 
        src={imageUrl} 
        alt={`Page ${number}`} 
        className="w-full h-full object-contain bg-white" 
      />
      
      {/* Hotspots layer */}
      {hotspots?.map((h, i) => renderHotspot(h, i))}

      {/* Edit indicator */}
      {isEditMode && (
        <div className="absolute top-2 right-2 z-20 pointer-events-none">
          <span className="bg-indigo-600 text-white text-[10px] font-bold px-2 py-1 rounded shadow-lg uppercase">
            Page {number}
          </span>
        </div>
      )}
    </div>
  );
});

const App: React.FC = () => {
  const [state, setState] = useState<AppState>({
    status: 'idle',
    pages: [],
    dimensions: null,
    metadata: null,
    error: null,
    isEditMode: false,
  });
  
  const [currentPage, setCurrentPage] = useState(0);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [newLink, setNewLink] = useState<{url: string, area: HotspotArea}>({ url: '', area: 'full' });
  const flipBookRef = useRef<any>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.type !== 'application/pdf') {
      setState(prev => ({ ...prev, error: 'Veuillez téléverser un fichier PDF valide.' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, status: 'loading', error: null }));
      
      const { imageUrls, dimensions } = await convertPdfToImages(file);
      const pages: FlipbookPage[] = imageUrls.map((url, idx) => ({
        imageUrl: url,
        pageNumber: idx + 1,
        hotspots: []
      }));

      setState(prev => ({ ...prev, pages, dimensions, status: 'analyzing' }));

      const textSample = await extractFirstPageText(file);
      const metadata = await analyzeMagazineContent(textSample);

      setState(prev => ({ ...prev, metadata, status: 'ready' }));
    } catch (err: any) {
      console.error(err);
      setState(prev => ({ ...prev, status: 'error', error: 'Erreur lors du traitement du PDF : ' + err.message }));
    }
  };

  const addHotspot = () => {
    if (!newLink.url) return;
    const targetPageIndex = currentPage; 
    
    setState(prev => {
      const newPages = [...prev.pages];
      if (!newPages[targetPageIndex].hotspots) newPages[targetPageIndex].hotspots = [];
      newPages[targetPageIndex].hotspots.push({ ...newLink });
      return { ...prev, pages: newPages };
    });
    
    setNewLink({ url: '', area: 'full' });
    setShowLinkModal(false);
  };

  const removeHotspot = (pageIndex: number, hotspotIndex: number) => {
    setState(prev => {
      const newPages = [...prev.pages];
      newPages[pageIndex].hotspots?.splice(hotspotIndex, 1);
      return { ...prev, pages: newPages };
    });
  };

  const reset = () => {
    setState({
      status: 'idle',
      pages: [],
      dimensions: null,
      metadata: null,
      error: null,
      isEditMode: false
    });
    setCurrentPage(0);
  };

  const baseWidth = 450;
  const computedHeight = state.dimensions 
    ? baseWidth * state.dimensions.aspectRatio 
    : 600;

  // Track active hotspots on current page for the list
  const activePageHotspots = state.pages[currentPage]?.hotspots || [];

  // Centering logic:
  // If we are at the beginning (page 0), the book should be shifted left to center the right-page cover.
  // If we are at the end (last page), the book should be shifted right to center the left-page backcover.
  const getBookStyle = () => {
    if (!state.pages.length) return {};
    const isCover = currentPage === 0;
    const isBackCover = currentPage === state.pages.length - 1;
    
    let transform = 'translateX(0)';
    if (isCover) transform = 'translateX(-25%)'; // Offset to center the right page
    if (isBackCover) transform = 'translateX(25%)'; // Offset to center the left page

    return {
      transform,
      transition: 'transform 0.6s cubic-bezier(0.645, 0.045, 0.355, 1)',
      margin: '0 auto'
    };
  };

  return (
    <div className="min-h-screen flex flex-col text-slate-900 bg-[#f4f4f5]">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md sticky top-0 z-50 border-b border-slate-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={reset}>
            <div className="bg-indigo-600 p-2 rounded-lg text-white">
              <BookOpen size={24} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">CAT<span className="text-indigo-600">flip</span></h1>
          </div>
          
          {state.status === 'ready' && (
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setState(p => ({...p, isEditMode: !p.isEditMode}))}
                className={`flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-all ${
                  state.isEditMode 
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' 
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300'
                }`}
              >
                {state.isEditMode ? <MousePointer2 size={18} /> : <LinkIcon size={18} />}
                <span>{state.isEditMode ? 'Quitter l\'édition' : 'Ajouter des liens'}</span>
              </button>
              <button 
                onClick={reset}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-700 rounded-full font-medium hover:bg-indigo-100 transition-all"
              >
                <RefreshCcw size={18} />
                <span>Nouveau</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 md:p-8 overflow-hidden">
        {state.status === 'idle' && (
          <div className="max-w-xl w-full text-center space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="space-y-4">
              <h2 className="text-4xl md:text-5xl font-serif font-bold text-slate-800 leading-tight">
                Transformez vos PDF en magazines immersifs
              </h2>
              <p className="text-lg text-slate-500 max-w-md mx-auto">
                Expérience de lecture fluide avec analyse de contenu intelligente et zones publicitaires interactives.
              </p>
            </div>

            <label className="block group cursor-pointer">
              <div className="border-2 border-dashed border-slate-300 group-hover:border-indigo-500 bg-white group-hover:bg-indigo-50/30 p-12 rounded-3xl transition-all duration-300 relative overflow-hidden">
                <div className="relative z-10 flex flex-col items-center gap-4">
                  <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                    <Upload size={32} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xl font-semibold text-slate-700">Cliquez pour téléverser votre PDF</p>
                    <p className="text-sm text-slate-400">Glissez-déposez ou parcourez vos fichiers</p>
                  </div>
                </div>
                <input type="file" className="hidden" accept="application/pdf" onChange={handleFileUpload} />
              </div>
            </label>
          </div>
        )}

        {(state.status === 'loading' || state.status === 'analyzing') && (
          <div className="text-center space-y-6">
            <div className="relative inline-block">
              <div className="w-24 h-24 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center text-indigo-600">
                <Sparkles size={32} className="animate-pulse" />
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-serif font-bold text-slate-800">
                {state.status === 'loading' ? 'Préparation des pages...' : 'Gemini analyse votre contenu...'}
              </h3>
              <p className="text-slate-500 animate-pulse">
                Conversion et analyse intelligente en cours.
              </p>
            </div>
          </div>
        )}

        {state.status === 'ready' && state.pages.length > 0 && (
          <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in zoom-in duration-500">
            {/* Sidebar Meta / Editor Panel */}
            <div className="lg:col-span-3 space-y-6 order-2 lg:order-1">
              {state.isEditMode ? (
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-indigo-200 space-y-6 sticky top-24 z-30">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-indigo-600">
                      <LinkIcon size={20} />
                      <h2 className="text-xl font-bold">Annonceurs</h2>
                    </div>
                    <p className="text-xs text-slate-500">Gérez les liens interactifs de la page {currentPage + 1}</p>
                  </div>

                  <button 
                    onClick={() => setShowLinkModal(true)}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition-colors"
                  >
                    <Plus size={18} />
                    Nouveau lien
                  </button>

                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Liens actifs sur cette page</h4>
                    {activePageHotspots.length === 0 ? (
                      <div className="text-center py-8 border-2 border-dashed border-slate-100 rounded-2xl">
                        <p className="text-xs text-slate-400 italic">Aucun lien défini</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                        {activePageHotspots.map((h, i) => (
                          <div key={i} className="group flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-700 truncate">{h.url}</p>
                              <p className="text-[10px] text-slate-400 uppercase">
                                {h.area === 'full' ? 'Pleine page' : 
                                 h.area === 'left' ? 'Côté gauche' : 
                                 h.area === 'right' ? 'Côté droit' : 
                                 h.area === 'top' ? 'Haut' : 'Bas'}
                              </p>
                            </div>
                            <button 
                              onClick={() => removeHotspot(currentPage, i)}
                              className="p-2 text-slate-300 hover:text-red-500 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 space-y-6">
                  <div className="space-y-2">
                    <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-indigo-600">Magazine AI-Généré</span>
                    <h2 className="text-2xl font-serif font-bold text-slate-800 leading-tight">
                      {state.metadata?.title}
                    </h2>
                  </div>
                  <div className="h-px bg-slate-100" />
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Note de l'Éditeur</h4>
                    <p className="text-sm text-slate-600 italic leading-relaxed">"{state.metadata?.editorNote}"</p>
                  </div>
                </div>
              )}

              {!state.isEditMode && (
                <div className="bg-indigo-600 p-6 rounded-3xl text-white shadow-lg shadow-indigo-200 space-y-3">
                  <div className="flex items-center gap-2 text-indigo-200 text-xs font-bold uppercase tracking-widest">
                    <Sparkles size={14} />
                    <span>Résumé Flash IA</span>
                  </div>
                  <p className="text-sm leading-relaxed text-indigo-50">
                    {state.metadata?.summary}
                  </p>
                </div>
              )}
            </div>

            {/* Flipbook Container */}
            <div className="lg:col-span-9 flex flex-col items-center gap-8 order-1 lg:order-2 relative">
              <div className="relative group w-full flex justify-center perspective-1000">
                <div style={getBookStyle()} className="w-full flex justify-center">
                  {/* @ts-ignore */}
                  <HTMLFlipBook
                    width={baseWidth}
                    height={computedHeight}
                    size="stretch"
                    minWidth={315}
                    maxWidth={1000}
                    minHeight={400}
                    maxHeight={1533}
                    maxShadowOpacity={0.5}
                    showCover={true}
                    mobileScrollSupport={true}
                    onFlip={(e: any) => setCurrentPage(e.data)}
                    className="page-shadow rounded-sm overflow-hidden"
                    ref={flipBookRef}
                  >
                    {state.pages.map((page, idx) => (
                      <Page 
                        key={idx} 
                        imageUrl={page.imageUrl} 
                        number={page.pageNumber} 
                        hotspots={page.hotspots}
                        isEditMode={state.isEditMode}
                      />
                    ))}
                  </HTMLFlipBook>
                </div>

                <button 
                  onClick={() => flipBookRef.current?.pageFlip()?.flipPrev()}
                  className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-4 md:-translate-x-12 w-12 h-12 bg-white rounded-full shadow-lg flex items-center justify-center text-slate-600 hover:bg-indigo-600 hover:text-white transition-all active:scale-90 z-20"
                >
                  <ChevronLeft size={24} />
                </button>
                <button 
                   onClick={() => flipBookRef.current?.pageFlip()?.flipNext()}
                   className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-4 md:translate-x-12 w-12 h-12 bg-white rounded-full shadow-lg flex items-center justify-center text-slate-600 hover:bg-indigo-600 hover:text-white transition-all active:scale-90 z-20"
                >
                  <ChevronRight size={24} />
                </button>
              </div>

              {/* Controls Footer */}
              <div className="bg-white px-8 py-4 rounded-full shadow-sm border border-slate-200 flex items-center gap-8 z-10">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-sm font-medium">Page</span>
                  <span className="bg-indigo-50 text-indigo-600 px-3 py-1 rounded-lg font-bold text-sm">
                    {currentPage + 1}
                  </span>
                  <span className="text-slate-300">sur</span>
                  <span className="text-slate-600 font-bold text-sm">{state.pages.length}</span>
                </div>
                <div className="w-px h-6 bg-slate-100" />
                <div className="flex items-center gap-4">
                  <button 
                    disabled={currentPage === 0}
                    onClick={() => flipBookRef.current?.pageFlip()?.flipPrev()}
                    className="p-2 text-slate-400 hover:text-indigo-600 disabled:opacity-30"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button 
                    disabled={currentPage === state.pages.length - 1}
                    onClick={() => flipBookRef.current?.pageFlip()?.flipNext()}
                    className="p-2 text-slate-400 hover:text-indigo-600 disabled:opacity-30"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Link Creation Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 space-y-6 animate-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Plus className="text-indigo-600" />
                Lien publicitaire
              </h3>
              <button onClick={() => setShowLinkModal(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">URL de l'Annonceur</label>
                <div className="relative">
                  <input 
                    type="url"
                    placeholder="https://www.exemple.com"
                    value={newLink.url}
                    onChange={(e) => setNewLink(p => ({...p, url: e.target.value}))}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  />
                  <ExternalLink size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300" />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Type de zone</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setNewLink(p => ({...p, area: 'full'}))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all ${newLink.area === 'full' ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-200'}`}
                  >
                    Pleine page
                  </button>
                  <button
                    onClick={() => setNewLink(p => ({...p, area: 'left'}))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all ${newLink.area === 'left' ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-200'}`}
                  >
                    Demi-gauche
                  </button>
                  <button
                    onClick={() => setNewLink(p => ({...p, area: 'right'}))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all ${newLink.area === 'right' ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-200'}`}
                  >
                    Demi-droite
                  </button>
                  <button
                    onClick={() => setNewLink(p => ({...p, area: 'top'}))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all ${newLink.area === 'top' ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-200'}`}
                  >
                    Demi-haut
                  </button>
                  <button
                    onClick={() => setNewLink(p => ({...p, area: 'bottom'}))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all ${newLink.area === 'bottom' ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-200'}`}
                  >
                    Demi-bas
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button 
                onClick={() => setShowLinkModal(false)}
                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-semibold hover:bg-slate-200 transition-colors"
              >
                Annuler
              </button>
              <button 
                onClick={addHotspot}
                disabled={!newLink.url}
                className="flex-[2] py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Footer */}
      <footer className="bg-slate-900 text-slate-400 py-6 px-6 text-center text-xs">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <p>© 2024 CATflip • Créé avec passion pour l'édition numérique</p>
          <div className="flex items-center gap-4">
            <a href="#" className="hover:text-white transition-colors">Documentation</a>
            <a href="#" className="hover:text-white transition-colors">Support</a>
            <a href="#" className="hover:text-white transition-colors">GCP Billing</a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
