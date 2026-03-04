import { ChangeDetectionStrategy, Component, signal, computed, ElementRef, ViewChild, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { GoogleGenAI, Type } from '@google/genai';

type MarkerType = 'outlet' | 'switch' | 'spotlight' | 'smart' | 'thermostat' | 'data' | 'ev_charger' | 'other' | 'room' | 'floor';

interface Marker {
  id: string;
  x: number;
  y: number;
  type: MarkerType;
  description: string;
  linkedRoomId?: string;
}

interface RoomDetails {
  name: string;
  type: string;
  length: number | null;
  width: number | null;
  height: number | null;
  specialConditions: string;
}

interface MarkerSetting {
  color: string;
  size: number;
}

interface SuggestedMarker {
  type: MarkerType;
  x: number;
  y: number;
  description: string;
}

interface AiRoomSuggestion {
  navn: string;
  anbefaling: string;
  markers?: SuggestedMarker[];
}

interface ProjectDetails {
  customerName: string;
  address: string;
  date: string;
  electrician: string;
}

interface Room {
  id: string;
  imageSrc: string | null;
  markers: Marker[];
  markerHistory: Marker[][];
  historyIndex: number;
  roomDetails: RoomDetails;
  aiSuggestions: AiRoomSuggestion[] | null;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [CommonModule, FormsModule, MatIconModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  viewState = signal<'start' | 'editor'>('start');

  projectDetails = signal<ProjectDetails>({
    customerName: '',
    address: '',
    date: new Date().toISOString().split('T')[0],
    electrician: ''
  });

  rooms = signal<Room[]>([this.createNewRoom()]);
  activeRoomId = signal<string>(this.rooms()[0].id);
  
  showProjectDetails = signal(false);
  showTotalSummary = signal(false);

  visibleLayers = signal<Record<MarkerType, boolean>>({
    outlet: true,
    switch: true,
    spotlight: true,
    smart: true,
    thermostat: true,
    data: true,
    ev_charger: true,
    other: true,
    room: true,
    floor: true
  });

  activeRoom = computed(() => this.rooms().find(r => r.id === this.activeRoomId()) || this.rooms()[0]);

  selectedType = signal<MarkerType>('outlet');
  
  markerSettings = signal<Record<MarkerType, MarkerSetting>>({
    outlet: { color: '#2563eb', size: 32 }, // blue-600
    switch: { color: '#16a34a', size: 32 }, // green-600
    spotlight: { color: '#eab308', size: 32 }, // yellow-500
    smart: { color: '#9333ea', size: 32 }, // purple-600
    thermostat: { color: '#ef4444', size: 32 }, // red-500
    data: { color: '#14b8a6', size: 32 }, // teal-500
    ev_charger: { color: '#059669', size: 32 }, // emerald-600
    other: { color: '#4b5563', size: 32 }, // gray-600
    room: { color: '#f97316', size: 40 }, // orange-500
    floor: { color: '#8b5cf6', size: 40 }, // violet-500
  });

  isAnalyzing = signal(false);

  roomTypes = ['Stue', 'Kjøkken', 'Bad', 'Soverom', 'Gang', 'Garasje', 'Utendørs', 'Etasje', 'Annet'];

  summary = computed(() => {
    const m = this.activeRoom().markers;
    return {
      total: m.length,
      outlet: m.filter(x => x.type === 'outlet').length,
      switch: m.filter(x => x.type === 'switch').length,
      spotlight: m.filter(x => x.type === 'spotlight').length,
      smart: m.filter(x => x.type === 'smart').length,
      thermostat: m.filter(x => x.type === 'thermostat').length,
      data: m.filter(x => x.type === 'data').length,
      ev_charger: m.filter(x => x.type === 'ev_charger').length,
      other: m.filter(x => x.type === 'other').length,
      room: m.filter(x => x.type === 'room').length,
      floor: m.filter(x => x.type === 'floor').length,
    };
  });

  totalSummary = computed(() => {
    const allMarkers = this.rooms().flatMap(r => r.markers);
    return {
      total: allMarkers.length,
      outlet: allMarkers.filter(x => x.type === 'outlet').length,
      switch: allMarkers.filter(x => x.type === 'switch').length,
      spotlight: allMarkers.filter(x => x.type === 'spotlight').length,
      smart: allMarkers.filter(x => x.type === 'smart').length,
      thermostat: allMarkers.filter(x => x.type === 'thermostat').length,
      data: allMarkers.filter(x => x.type === 'data').length,
      ev_charger: allMarkers.filter(x => x.type === 'ev_charger').length,
      other: allMarkers.filter(x => x.type === 'other').length,
      room: allMarkers.filter(x => x.type === 'room').length,
      floor: allMarkers.filter(x => x.type === 'floor').length,
    };
  });

  estimatedCost = computed(() => {
    const s = this.totalSummary();
    // Example prices (can be made configurable later)
    return (s.outlet * 1500) + 
           (s.switch * 1200) + 
           (s.spotlight * 2000) + 
           (s.smart * 2500) + 
           (s.thermostat * 3000) + 
           (s.data * 1800) + 
           (s.ev_charger * 15000) + 
           (s.other * 1000);
  });
  
  @ViewChild('imageContainer') imageContainer!: ElementRef<HTMLDivElement>;

  createNewRoom(): Room {
    return {
      id: Math.random().toString(36).substring(2, 9),
      imageSrc: null,
      markers: [],
      markerHistory: [[]],
      historyIndex: 0,
      roomDetails: {
        name: '',
        type: 'Stue',
        length: null,
        width: null,
        height: null,
        specialConditions: ''
      },
      aiSuggestions: null
    };
  }

  addRoom() {
    const newRoom = this.createNewRoom();
    this.rooms.update(rooms => [...rooms, newRoom]);
    this.activeRoomId.set(newRoom.id);
  }

  removeRoom(id: string, event: Event) {
    event.stopPropagation();
    
    if (this.rooms().length <= 1) {
      alert('Du kan ikke slette det siste rommet.');
      return;
    }
    
    let newActiveId: string | undefined;
    this.rooms.update(rooms => {
      const filtered = rooms.filter(r => r.id !== id);
      if (this.activeRoomId() === id && filtered.length > 0) {
        newActiveId = filtered[0].id;
      }
      return filtered;
    });
    if (newActiveId) {
      this.activeRoomId.set(newActiveId);
    }
    
    // Also remove any marker linked to this room
    this.rooms.update(rooms => rooms.map(r => {
      const hasLinkedMarker = r.markers.some(m => m.linkedRoomId === id);
      if (hasLinkedMarker) {
        const newMarkers = r.markers.filter(m => m.linkedRoomId !== id);
        const newHistory = r.markerHistory.slice(0, r.historyIndex + 1);
        newHistory.push(newMarkers);
        return {
          ...r,
          markers: newMarkers,
          markerHistory: newHistory,
          historyIndex: newHistory.length - 1
        };
      }
      return r;
    }));
  }

  updateProjectDetails(field: keyof ProjectDetails, value: string) {
    this.projectDetails.update(details => ({ ...details, [field]: value }));
  }

  toggleLayer(type: MarkerType) {
    this.visibleLayers.update(layers => ({ ...layers, [type]: !layers[type] }));
  }

  updateRoomDetails(field: keyof RoomDetails, value: string | number | null) {
    this.rooms.update(rooms => rooms.map(r => {
      if (r.id === this.activeRoomId()) {
        return { ...r, roomDetails: { ...r.roomDetails, [field]: value } };
      }
      return r;
    }));
  }

  updateMarkerSetting(type: MarkerType, field: keyof MarkerSetting, value: string | number) {
    this.markerSettings.update(settings => ({
      ...settings,
      [type]: { ...settings[type], [field]: value }
    }));
  }

  handleImageUpload(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        this.rooms.update(rooms => rooms.map(r => {
          if (r.id === this.activeRoomId()) {
            return {
              ...r,
              imageSrc: e.target?.result as string,
              markers: [],
              markerHistory: [[]],
              historyIndex: 0,
              aiSuggestions: null
            };
          }
          return r;
        }));
      };
      reader.readAsDataURL(file);
    }
  }

  private updateMarkers(newMarkers: Marker[]) {
    this.rooms.update(rooms => rooms.map(r => {
      if (r.id === this.activeRoomId()) {
        const newHistory = r.markerHistory.slice(0, r.historyIndex + 1);
        newHistory.push(newMarkers);
        return { 
          ...r, 
          markers: newMarkers,
          markerHistory: newHistory,
          historyIndex: newHistory.length - 1
        };
      }
      return r;
    }));
  }

  handleImageClick(event: MouseEvent) {
    if (!this.activeRoom().imageSrc) return;

    const container = this.imageContainer.nativeElement;
    const rect = container.getBoundingClientRect();
    
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;

    const newMarker: Marker = {
      id: Math.random().toString(36).substring(2, 9),
      x,
      y,
      type: this.selectedType(),
      description: ''
    };

    if (newMarker.type === 'room') {
      const newRoom = this.createNewRoom();
      newRoom.roomDetails.name = 'Nytt rom';
      newMarker.linkedRoomId = newRoom.id;
      this.rooms.update(rooms => [...rooms, newRoom]);
    } else if (newMarker.type === 'floor') {
      const newRoom = this.createNewRoom();
      newRoom.roomDetails.name = 'Ny etasje';
      newRoom.roomDetails.type = 'Etasje';
      newMarker.linkedRoomId = newRoom.id;
      this.rooms.update(rooms => [...rooms, newRoom]);
    }

    const newMarkers = [...this.activeRoom().markers, newMarker];
    this.updateMarkers(newMarkers);
  }

  updateMarkerDescription(id: string, description: string) {
    let linkedRoomIdToUpdate: string | undefined;
    
    const newMarkers = this.activeRoom().markers.map(m => {
      if (m.id === id) {
        if ((m.type === 'room' || m.type === 'floor') && m.linkedRoomId) {
          linkedRoomIdToUpdate = m.linkedRoomId;
        }
        return { ...m, description };
      }
      return m;
    });
    
    this.updateMarkers(newMarkers);
    
    if (linkedRoomIdToUpdate) {
      this.rooms.update(rooms => rooms.map(r => {
        if (r.id === linkedRoomIdToUpdate) {
          return { ...r, roomDetails: { ...r.roomDetails, name: description } };
        }
        return r;
      }));
    }
  }

  removeMarker(id: string) {
    const markerToRemove = this.activeRoom().markers.find(m => m.id === id);
    const linkedRoomId = (markerToRemove?.type === 'room' || markerToRemove?.type === 'floor') ? markerToRemove.linkedRoomId : undefined;

    const newMarkers = this.activeRoom().markers.filter(m => m.id !== id);
    this.updateMarkers(newMarkers);
    
    if (linkedRoomId) {
      let newActiveId: string | undefined;
      this.rooms.update(rooms => {
        const filtered = rooms.filter(r => r.id !== linkedRoomId);
        if (this.activeRoomId() === linkedRoomId && filtered.length > 0) {
          newActiveId = filtered[0].id;
        }
        return filtered;
      });
      if (newActiveId) {
        this.activeRoomId.set(newActiveId);
      }
    }
  }

  undo() {
    this.rooms.update(rooms => rooms.map(r => {
      if (r.id === this.activeRoomId() && r.historyIndex > 0) {
        const newIndex = r.historyIndex - 1;
        return {
          ...r,
          markers: r.markerHistory[newIndex],
          historyIndex: newIndex
        };
      }
      return r;
    }));
  }

  redo() {
    this.rooms.update(rooms => rooms.map(r => {
      if (r.id === this.activeRoomId() && r.historyIndex < r.markerHistory.length - 1) {
        const newIndex = r.historyIndex + 1;
        return {
          ...r,
          markers: r.markerHistory[newIndex],
          historyIndex: newIndex
        };
      }
      return r;
    }));
  }

  canUndo = computed(() => this.activeRoom().historyIndex > 0);
  canRedo = computed(() => this.activeRoom().historyIndex < this.activeRoom().markerHistory.length - 1);

  getIconForType(type: MarkerType): string {
    switch (type) {
      case 'outlet': return 'power';
      case 'switch': return 'toggle_on';
      case 'spotlight': return 'lightbulb';
      case 'smart': return 'router';
      case 'thermostat': return 'thermostat';
      case 'data': return 'settings_ethernet';
      case 'ev_charger': return 'ev_station';
      case 'other': return 'build';
      case 'room': return 'meeting_room';
      case 'floor': return 'layers';
      default: return 'place';
    }
  }

  getLabelForType(type: MarkerType): string {
    switch (type) {
      case 'outlet': return 'Stikkontakt';
      case 'switch': return 'Lysbryter';
      case 'spotlight': return 'Spotlight';
      case 'smart': return 'Smart-styring';
      case 'thermostat': return 'Termostat';
      case 'data': return 'Nettverk/Data';
      case 'ev_charger': return 'Elbillader';
      case 'other': return 'Annet';
      case 'room': return 'Rom';
      case 'floor': return 'Etasje/Nivå';
      default: return 'Ukjent';
    }
  }

  draggingMarkerId = signal<string | null>(null);

  startDrag(event: MouseEvent, id: string) {
    event.stopPropagation();
    this.draggingMarkerId.set(id);
  }

  @HostListener('window:mousemove', ['$event'])
  onMouseMove(event: MouseEvent) {
    const id = this.draggingMarkerId();
    if (!id) return;
    
    const container = this.imageContainer.nativeElement;
    const rect = container.getBoundingClientRect();
    
    let x = ((event.clientX - rect.left) / rect.width) * 100;
    let y = ((event.clientY - rect.top) / rect.height) * 100;
    
    x = Math.max(0, Math.min(100, x));
    y = Math.max(0, Math.min(100, y));

    this.rooms.update(rooms => rooms.map(r => {
      if (r.id === this.activeRoomId()) {
        return {
          ...r,
          markers: r.markers.map(m => m.id === id ? { ...m, x, y } : m)
        };
      }
      return r;
    }));
  }

  @HostListener('window:mouseup')
  onMouseUp() {
    if (this.draggingMarkerId()) {
      this.updateMarkers(this.activeRoom().markers);
      this.draggingMarkerId.set(null);
    }
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) {
        if (this.canRedo()) this.redo();
      } else {
        if (this.canUndo()) this.undo();
      }
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      if (this.canRedo()) this.redo();
    } else {
      switch(event.key) {
        case '1': this.selectedType.set('outlet'); break;
        case '2': this.selectedType.set('switch'); break;
        case '3': this.selectedType.set('spotlight'); break;
        case '4': this.selectedType.set('smart'); break;
        case '5': this.selectedType.set('thermostat'); break;
        case '6': this.selectedType.set('data'); break;
        case '7': this.selectedType.set('ev_charger'); break;
        case '8': this.selectedType.set('other'); break;
        case '9': this.selectedType.set('room'); break;
        case '0': this.selectedType.set('floor'); break;
      }
    }
  }

  saveProject() {
    const projectData = {
      projectDetails: this.projectDetails(),
      rooms: this.rooms()
    };
    const data = JSON.stringify(projectData);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elplan-${this.projectDetails().customerName || 'prosjekt'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  loadProject(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target?.result as string);
          if (data.rooms && data.projectDetails) {
            this.rooms.set(data.rooms);
            this.projectDetails.set(data.projectDetails);
            this.activeRoomId.set(data.rooms[0].id);
          } else if (Array.isArray(data)) {
            // Legacy support for old save format
            this.rooms.set(data);
            this.activeRoomId.set(data[0].id);
          }
        } catch {
          alert('Kunne ikke laste prosjektet. Filen er kanskje korrupt.');
        }
      };
      reader.readAsText(file);
    }
    (event.target as HTMLInputElement).value = '';
  }

  async analyzeFloorPlan() {
    const img = this.activeRoom().imageSrc;
    if (!img) return;

    this.isAnalyzing.set(true);
    try {
      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      
      const match = img.match(/^data:(image\/[a-zA-Z0-9]+);base64,(.+)$/);
      if (!match) throw new Error("Invalid image format");
      
      const mimeType = match[1];
      const base64Data = match[2];

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            },
            {
              text: "Dette er et bilde av en hustegning eller et rom. Hvis det er en hustegning, identifiser rommene og plasser en markør av type 'room' i sentrum av hvert rom, med rommets navn som beskrivelse. Gi også en kort anbefaling for elektrisk installasjon for hvert rom. Hvis det er et bilde av et enkelt rom, foreslå plassering av stikkontakter, brytere, etc. Returner som JSON."
            }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                navn: { type: Type.STRING, description: "Navn på rommet" },
                anbefaling: { type: Type.STRING, description: "Anbefaling for elektrisk installasjon" },
                markers: {
                  type: Type.ARRAY,
                  description: "Foreslåtte markører for dette rommet",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING, description: "Type markør: 'outlet', 'switch', 'spotlight', 'smart', 'thermostat', 'data', 'ev_charger', 'other', 'room', eller 'floor'" },
                      x: { type: Type.NUMBER, description: "X-koordinat i prosent (0-100) for plassering på bildet" },
                      y: { type: Type.NUMBER, description: "Y-koordinat i prosent (0-100) for plassering på bildet" },
                      description: { type: Type.STRING, description: "Kort beskrivelse av markøren" }
                    },
                    required: ["type", "x", "y", "description"]
                  }
                }
              },
              required: ["navn", "anbefaling"]
            }
          }
        }
      });

      if (response.text) {
        const suggestions = JSON.parse(response.text) as AiRoomSuggestion[];
        this.rooms.update(rooms => rooms.map(r => {
          if (r.id === this.activeRoomId()) {
            return { ...r, aiSuggestions: suggestions };
          }
          return r;
        }));
      }
    } catch (error) {
      console.error("Error analyzing floor plan:", error);
      alert("Kunne ikke analysere bildet. Prøv igjen senere.");
    } finally {
      this.isAnalyzing.set(false);
    }
  }

  applyAiMarkers(suggestion: AiRoomSuggestion) {
    if (!suggestion.markers || suggestion.markers.length === 0) return;
    
    const newRoomsToCreate: Room[] = [];

    const aiNewMarkers: Marker[] = suggestion.markers.map(sm => {
      const marker: Marker = {
        id: Math.random().toString(36).substring(2, 9),
        x: sm.x,
        y: sm.y,
        type: sm.type,
        description: sm.description
      };
      
      if (marker.type === 'room') {
        const newRoom = this.createNewRoom();
        newRoom.roomDetails.name = marker.description || suggestion.navn || 'Nytt rom';
        newRoom.roomDetails.specialConditions = suggestion.anbefaling || '';
        marker.linkedRoomId = newRoom.id;
        newRoomsToCreate.push(newRoom);
      } else if (marker.type === 'floor') {
        const newRoom = this.createNewRoom();
        newRoom.roomDetails.name = marker.description || 'Ny etasje';
        newRoom.roomDetails.type = 'Etasje';
        marker.linkedRoomId = newRoom.id;
        newRoomsToCreate.push(newRoom);
      }
      
      return marker;
    });

    if (newRoomsToCreate.length > 0) {
      this.rooms.update(rooms => [...rooms, ...newRoomsToCreate]);
    }

    const newMarkers = [...this.activeRoom().markers, ...aiNewMarkers];
    this.updateMarkers(newMarkers);
  }
  
  printReport() {
    window.print();
  }
}
