"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Receipt,
  CheckCircle2,
  UtensilsCrossed,
  IndianRupee,
  CreditCard,
  Smartphone,
  Clock,
  ShoppingBag,
  Sparkles,
  Flame,
  Check,
  AlertTriangle,
  X,
  AlertCircle,
  Plus,
  Coffee,
  ChevronRight,
  Star,
  Heart,
  Phone,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatCustomerPhone, getApiUrl } from "@/lib/utils";
import { getDemoHeaders } from "@/lib/staffAuth";

export default function BillPage() {
  const { placedServes, isLoaded, tableNumber, sessionId, sessionStatus, customerPhone, markSessionBilled } = useCart();

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isRequestingLocal, setIsRequestingLocal] = useState(false);

  // In-app Bill Feedback State
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackTags, setFeedbackTags] = useState<string[]>([]);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const apiUrl = getApiUrl();

  // Check if feedback already submitted for this session
  useEffect(() => {
    if (!sessionId) return;
    const checkFeedback = async () => {
      try {
        const res = await fetch(`${apiUrl}/feedback/session/${sessionId}`);
        if (res.ok) {
          const data = await res.json();
          if (data.submitted) {
            setFeedbackSubmitted(true);
            if (data.feedback?.overall_rating) {
              setFeedbackRating(data.feedback.overall_rating);
            }
          }
        }
      } catch (err) {
        console.warn("Could not check session feedback:", err);
      }
    };
    checkFeedback();
  }, [sessionId, apiUrl]);

  const handleSubmitBillFeedback = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!sessionId || isSubmittingFeedback) return;
    setIsSubmittingFeedback(true);
    try {
      const res = await fetch(`${apiUrl}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({
          source: "bill_request",
          sessionId,
          tableNumber: tableNumber ? parseInt(tableNumber, 10) : null,
          overallRating: feedbackRating,
          tags: feedbackTags,
          comment: feedbackComment.trim() || null,
        }),
      });
      if (res.ok) {
        setFeedbackSubmitted(true);
      }
    } catch (err) {
      console.error("Error submitting bill feedback:", err);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-stone-500 text-xs font-bold uppercase tracking-widest">
            Loading bill details...
          </p>
        </div>
      </div>
    );
  }

  const isParcel = Number(tableNumber) > 100;

  const isServerBilled = sessionStatus?.startsWith("billed");
  const serverPaymentMethod = sessionStatus?.includes("_") ? sessionStatus.split("_")[1] : null;

  const subtotal = placedServes.reduce((acc, serve) => acc + serve.serveTotal, 0);
  const gst = Math.round(subtotal * 0.05);
  const platformFee = subtotal > 0 ? 15 : 0;
  const grandTotal = subtotal > 0 ? subtotal + gst + platformFee : 0;

  const allItems = placedServes.flatMap((serve) => serve.items);
  const hasItems = allItems.length > 0;
  const allReadyOrServed =
    hasItems &&
    allItems.every(
      (item) => (item as any).status === "ready" || (item as any).status === "served"
    );

  const handleRequestBill = async (method: string) => {
    if (isRequestingLocal || isServerBilled || !sessionId) return;
    setIsRequestingLocal(true);
    setShowPaymentModal(false);

    try {
      const res = await fetch(`${apiUrl}/sessions/${sessionId}/bill`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ paymentMethod: method }),
      });

      if (!res.ok) throw new Error("Failed to request bill on backend");
      markSessionBilled(method);
    } catch (err) {
      console.error("Error requesting bill:", err);
      alert("Failed to request bill. Please check your connection.");
    } finally {
      setIsRequestingLocal(false);
    }
  };

  const getStatusBadge = (status: string | undefined) => {
    if (!status) return null;
    switch (status) {
      case "out_of_stock":
        return (
          <span className="inline-flex items-center gap-1 text-[9px] bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full font-black uppercase">
            <AlertTriangle size={10} className="text-rose-500" /> Out of Stock (Removed)
          </span>
        );
      case "waiting_confirmation":
        return (
          <span className="inline-flex items-center gap-1 text-[9px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-black uppercase">
            <Clock size={10} /> Queued
          </span>
        );
      case "pending":
      case "preparing":
        return (
          <span className="inline-flex items-center gap-1 text-[9px] bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full font-black uppercase">
            <Flame size={10} className="text-amber-500 animate-pulse" /> Cooking
          </span>
        );
      case "ready":
        return (
          <span className="inline-flex items-center gap-1 text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-black uppercase animate-pulse">
            <Sparkles size={10} className="text-emerald-500" /> Ready
          </span>
        );
      case "served":
        return (
          <span className="inline-flex items-center gap-1 text-[9px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full font-black uppercase">
            <Check size={10} /> Served
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-stone-900 flex flex-col font-sans relative selection:bg-orange-500/20">
      
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-[#faf9f6]/90 backdrop-blur-md px-4 sm:px-6 py-4 flex items-center justify-between border-b border-stone-200/60">
        {!isParcel ? (
          <Link
            href={`/customer/menu?table=${tableNumber}`}
            className="p-2 bg-white rounded-xl border border-stone-200 hover:bg-stone-50 transition shadow-2xs"
          >
            <ArrowLeft size={18} className="text-stone-800" />
          </Link>
        ) : (
          <div className="w-9" />
        )}

        <div className="flex flex-col items-center">
          <h1 className="text-base font-black text-stone-900 leading-none">Dining Receipt</h1>
          <span
            className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full mt-1 ${
              isParcel ? "bg-purple-100 text-purple-700" : "bg-orange-100 text-orange-700"
            }`}
          >
            {isParcel ? `Token #${Number(tableNumber) - 100}` : `Table #${tableNumber}`}
          </span>
        </div>

        <div className="w-9" />
      </header>

      {/* Main Container */}
      <main className="flex-1 p-4 sm:p-6 max-w-lg mx-auto w-full pb-44">
        
        {placedServes.length === 0 && !isServerBilled ? (
          <div className="flex flex-col items-center justify-center pt-16 text-center">
            <div className="w-20 h-20 bg-stone-100 rounded-3xl flex items-center justify-center mb-4 text-stone-400">
              <Receipt size={36} />
            </div>
            <h2 className="text-lg font-black text-stone-800">No active orders yet</h2>
            <p className="text-stone-500 text-xs mt-1.5 max-w-xs leading-relaxed">
              Place an order from the menu to view and track your kitchen bill here.
            </p>
            {!isParcel && (
              <Link href={`/customer/menu?table=${tableNumber}`} className="mt-6">
                <button className="bg-orange-600 hover:bg-orange-700 text-white py-3.5 px-8 rounded-2xl font-black text-xs uppercase tracking-wider shadow-md shadow-orange-600/20 active:scale-95 transition-all">
                  Go to Menu
                </button>
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            
            {/* Server Billed Alert Banner */}
            {isServerBilled && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 shadow-2xs animate-in slide-in-from-top-4 duration-300">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 size={22} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-emerald-900 leading-tight">
                      Bill Requested Successfully!
                    </h3>
                    <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider mt-0.5">
                      Selected Payment: {serverPaymentMethod || "Pending"}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-emerald-800 mt-3 bg-white/70 p-3 rounded-2xl leading-relaxed">
                  {isParcel
                    ? "Please head to the cashier desk to complete payment and collect your fresh takeaway order."
                    : "The billing desk has been notified. A waiter will arrive at your table shortly with the bill and payment terminal."}
                </p>
              </div>
            )}

            {/* IN-APP DINING FEEDBACK CARD */}
            {hasItems && (
              feedbackSubmitted ? (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-4 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Heart size={18} fill="currentColor" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-stone-900">
                        Thank you for your {feedbackRating}★ dining feedback!
                      </p>
                      <p className="text-[10px] text-stone-500 font-medium">
                        Your review has been shared with our kitchen and floor team.
                      </p>
                    </div>
                  </div>
                  <div className="flex text-amber-400 gap-0.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        size={14}
                        fill={s <= feedbackRating ? "currentColor" : "none"}
                        className={s <= feedbackRating ? "text-amber-400" : "text-stone-200"}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className={`bg-white rounded-3xl p-5 border shadow-2xs transition-all ${
                  isServerBilled ? "border-orange-300 ring-2 ring-orange-500/10" : "border-stone-200/80"
                }`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                        <Star size={16} fill="currentColor" />
                      </div>
                      <div>
                        <h3 className="text-xs font-black text-stone-900 leading-none">
                          Rate Your Dining Experience
                        </h3>
                        <p className="text-[10px] text-stone-400 font-medium mt-0.5">
                          {isServerBilled ? "While waiting for the bill / waiter..." : "1-tap quick review"}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-black uppercase text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                      Feedback
                    </span>
                  </div>

                  {/* 5 Stars */}
                  <div className="flex items-center justify-center gap-2 py-2 mb-2 bg-stone-50/80 rounded-2xl border border-stone-100">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setFeedbackRating(s)}
                        className="p-1 transform hover:scale-115 active:scale-95 transition-all cursor-pointer"
                        title={`Rate ${s} stars`}
                      >
                        <Star
                          size={24}
                          fill={s <= feedbackRating ? "currentColor" : "none"}
                          className={s <= feedbackRating ? "text-amber-400" : "text-stone-300"}
                        />
                      </button>
                    ))}
                  </div>

                  {/* Quick Tags */}
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {["Delicious Food", "Fast Service", "Polite Waiter", "Warm Ambience"].map((tag) => {
                      const isSel = feedbackTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setFeedbackTags((prev) =>
                              prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                            )
                          }
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition-all cursor-pointer ${
                            isSel
                              ? "bg-orange-600 text-white"
                              : "bg-stone-100 hover:bg-stone-200 text-stone-700"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>

                  {/* Comment & Submit Button */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Chef or waiter compliments? (Optional)"
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium focus:bg-white focus:border-orange-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSubmitBillFeedback()}
                      disabled={isSubmittingFeedback}
                      className="px-4 py-2 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-black transition cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {isSubmittingFeedback ? "Saving..." : "Submit"}
                    </button>
                  </div>
                </div>
              )
            )}

            {/* Receipt Card */}
            <div className="bg-white rounded-3xl border border-stone-200/80 shadow-2xs overflow-hidden">
              
              {/* Receipt Header */}
              <div className="p-6 text-center border-b border-dashed border-stone-200 bg-[#faf9f6]">
                <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto mb-2">
                  {isParcel ? <ShoppingBag size={24} /> : <UtensilsCrossed size={24} />}
                </div>
                <h2 className="text-lg font-black text-stone-900">Foodie Delight</h2>
                <p className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mt-0.5">
                  Live Table Summary
                </p>
                {customerPhone && customerPhone.trim() !== "" && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/80 text-[11px] font-bold text-stone-700 shadow-2xs">
                    <Phone size={11} className="text-orange-600 shrink-0" />
                    <span>Guest Mobile: {formatCustomerPhone(customerPhone)}</span>
                  </div>
                )}
              </div>

              {/* Items Breakdown by Serve Round */}
              <div className="p-6 border-b border-dashed border-stone-200 space-y-6">
                {placedServes.map((serve) => (
                  <div key={serve.serveNumber} className="space-y-3">
                    <div className="flex justify-between items-center pb-1.5 border-b border-stone-100">
                      <span className="text-[10px] font-black uppercase tracking-widest text-stone-400">
                        {isParcel ? `Takeaway Round ${serve.serveNumber}` : `Round #${serve.serveNumber}`}
                      </span>
                      <span className="text-[10px] font-bold text-stone-500">
                        ₹{serve.serveTotal}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {serve.items.map((item, itemIdx) => {
                        const isOOS = item.status === "out_of_stock" || item.isOutOfStock;
                        return (
                          <div
                            key={item.order_item_id || `${item.id}_${item.is_parcel ? "parcel" : "dinein"}_${itemIdx}`}
                            className="flex justify-between items-start gap-3"
                          >
                            <div className="flex items-start gap-2 flex-1">
                              <span className={isOOS ? "text-xs font-black text-stone-400 w-5 line-through" : "text-xs font-black text-stone-900 w-5"}>
                                {item.quantity}×
                              </span>
                              <div>
                                <div className={isOOS ? "text-xs font-bold text-rose-500 line-through leading-snug flex items-center gap-1.5 flex-wrap" : "text-xs font-bold text-stone-800 leading-snug flex items-center gap-1.5 flex-wrap"}>
                                  <span className="font-black text-stone-900">
                                    {item.name}
                                  </span>
                                  {(item.variant_name || (item as any).variantName) && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-200">
                                      {item.variant_name || (item as any).variantName}
                                    </span>
                                  )}
                                  {item.is_parcel && (
                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded border border-purple-200">
                                      <ShoppingBag size={10} /> Parcel
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1">{getStatusBadge(isOOS ? "out_of_stock" : (item as any).status)}</div>
                              </div>
                            </div>
                            <span className={isOOS ? "text-xs font-bold text-stone-400 line-through shrink-0" : "text-xs font-bold text-stone-900 shrink-0"}>
                              ₹{item.price * item.quantity}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Mathematical Totals */}
              <div className="p-6 space-y-2.5 bg-white">
                <div className="flex justify-between text-xs text-stone-500 font-medium">
                  <span>Subtotal</span>
                  <span>₹{subtotal}</span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 font-medium">
                  <span>GST (5%)</span>
                  <span>₹{gst}</span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 font-medium pb-2 border-b border-dashed border-stone-200">
                  <span>Platform Fee</span>
                  <span>₹{platformFee}</span>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <span className="text-sm font-black text-stone-900">Total Payable</span>
                  <span className="text-2xl font-black text-orange-600">₹{grandTotal}</span>
                </div>
              </div>

            </div>

            {/* Concept 1: The "Sweet Tooth" Upsell Banner (Revenue Driver) */}
            {!isServerBilled && (
              <div className="bg-gradient-to-br from-amber-50 via-orange-50/70 to-rose-50 border border-amber-200/90 rounded-3xl p-5 shadow-2xs relative overflow-hidden">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-500/20 text-2xl">
                    🍨
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                        Craving a Sweet Finish?
                      </span>
                      <Sparkles size={13} className="text-amber-500" />
                    </div>
                    <h4 className="text-sm font-black text-stone-900 leading-tight mt-1.5">
                      Still got room for dessert or coffee?
                    </h4>
                    <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                      Treat yourself to an ice cream, hot beverage, or an extra snack before closing the table tab.
                    </p>

                    {/* Quick Category Action Chips */}
                    <div className="flex flex-wrap items-center gap-2 mt-3 pt-1">
                      <Link
                        href={`/customer/menu?table=${tableNumber}&category=Desserts`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-amber-100 border border-amber-200 text-stone-800 rounded-xl text-xs font-bold transition shadow-2xs active:scale-95"
                      >
                        <span>🍨 Desserts</span>
                        <ChevronRight size={12} className="text-stone-400" />
                      </Link>
                      <Link
                        href={`/customer/menu?table=${tableNumber}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-orange-100 border border-orange-200 text-stone-800 rounded-xl text-xs font-bold transition shadow-2xs active:scale-95"
                      >
                        <span>☕ Hot Coffee & Drinks</span>
                        <ChevronRight size={12} className="text-stone-400" />
                      </Link>
                      <Link
                        href={`/customer/menu?table=${tableNumber}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-stone-100 border border-stone-200 text-stone-800 rounded-xl text-xs font-bold transition shadow-2xs active:scale-95"
                      >
                        <span>🥘 Extra Starters</span>
                        <ChevronRight size={12} className="text-stone-400" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}
      </main>

      {/* Sticky Bottom Action (Concept 2: Dual Action Re-order + Request Bill) */}
      {placedServes.length > 0 && !isServerBilled && (
        <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md p-4 border-t border-stone-200/80 shadow-lg z-30">
          <div className="max-w-lg mx-auto">
            {!allReadyOrServed && (
              <p className="text-[10px] text-center text-amber-700 font-black uppercase mb-2 tracking-widest flex items-center justify-center gap-1">
                <Clock size={12} />
                <span>Bill request unlocks once all items are served</span>
              </p>
            )}

            <div className="flex items-center gap-2.5">
              {/* Secondary CTA: Order Something Else */}
              <Link
                href={`/customer/menu?table=${tableNumber}`}
                className="py-3.5 px-4 rounded-2xl font-black text-xs text-stone-800 bg-stone-100 hover:bg-stone-200 active:scale-98 transition flex items-center justify-center gap-1.5 border border-stone-200 shadow-2xs shrink-0 cursor-pointer"
                title="Return to the menu to order more items"
              >
                <Plus size={15} className="text-orange-600 stroke-[3]" />
                <span>Order More</span>
              </Link>

              {/* Primary CTA: Request Bill & Payment */}
              <button
                onClick={() => allReadyOrServed && setShowPaymentModal(true)}
                disabled={isRequestingLocal || !allReadyOrServed}
                className={`flex-1 py-3.5 px-4 rounded-2xl font-black text-xs tracking-wide shadow-md transition-all flex items-center justify-center gap-2 active:scale-98 cursor-pointer ${
                  !allReadyOrServed
                    ? "bg-stone-200 text-stone-400 cursor-not-allowed shadow-none"
                    : "bg-orange-600 hover:bg-orange-700 text-white shadow-orange-600/25"
                }`}
              >
                {isRequestingLocal ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Notifying Desk...</span>
                  </>
                ) : !allReadyOrServed ? (
                  <>
                    <Clock size={15} />
                    <span>Cooking in Progress</span>
                  </>
                ) : (
                  <>
                    <Receipt size={15} />
                    <span>Request Bill & Pay</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Method Selection Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-4 transition-opacity">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-stone-200 animate-in slide-in-from-bottom-8 sm:zoom-in-95 duration-200">
            
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-lg font-black text-stone-900 leading-tight">Payment Preference</h3>
                <p className="text-xs text-stone-500 mt-0.5">Choose how you wish to pay your bill.</p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 mb-4">
              
              <button
                onClick={() => handleRequestBill("upi")}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-stone-200 hover:border-purple-500 hover:bg-purple-50/50 transition-all text-left active:scale-98 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center font-bold">
                    <Smartphone size={20} />
                  </div>
                  <div>
                    <span className="font-black text-sm text-stone-900 block group-hover:text-purple-700">UPI / QR Scan</span>
                    <span className="text-[10px] text-stone-400">GPay, PhonePe, Paytm QR</span>
                  </div>
                </div>
                <span className="text-xs font-bold text-purple-600">Select →</span>
              </button>

              <button
                onClick={() => handleRequestBill("card")}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-stone-200 hover:border-blue-500 hover:bg-blue-50/50 transition-all text-left active:scale-98 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                    <CreditCard size={20} />
                  </div>
                  <div>
                    <span className="font-black text-sm text-stone-900 block group-hover:text-blue-700">Credit / Debit Card</span>
                    <span className="text-[10px] text-stone-400">Card swipe machine at table</span>
                  </div>
                </div>
                <span className="text-xs font-bold text-blue-600">Select →</span>
              </button>

              <button
                onClick={() => handleRequestBill("cash")}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-stone-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-all text-left active:scale-98 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                    <IndianRupee size={20} />
                  </div>
                  <div>
                    <span className="font-black text-sm text-stone-900 block group-hover:text-emerald-700">Cash Settlement</span>
                    <span className="text-[10px] text-stone-400">Pay cash directly with waiter</span>
                  </div>
                </div>
                <span className="text-xs font-bold text-emerald-600">Select →</span>
              </button>

            </div>

            <button
              onClick={() => setShowPaymentModal(false)}
              className="w-full py-2.5 text-stone-400 hover:text-stone-700 text-xs font-bold transition"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
