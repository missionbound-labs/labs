// @ts-check
/** @typedef {{route:string,probabilities:Record<string,number>,text:string,label?:string}} Recording */
/** @param {Recording} row @param {number} threshold Integer percent. */
export function route(row, threshold) {
  const score = Math.round(100 * row.probabilities[row.route]);
  const ranked = Object.entries(row.probabilities).sort((a,b)=>b[1]-a[1]);
  const ask = score < threshold;
  // TypeSafe's offer floor, including its two-choice minimum when available.
  const offered = ask ? ranked.filter(([,p],i)=>i<2 || (i<4 && p>=0.1)).map(([key])=>key) : [];
  return {score,ask,offered};
}

/** @param {Recording[]} rows @param {number} threshold */
export function evaluate(rows,threshold) {
  let asked = 0, wrong = 0, missed = 0;
  const errors = [];
  for(const row of rows) {
    const {ask,offered,score} = route(row,threshold);
    if(ask) asked++;
    if(ask ? offered.includes(row.label ?? '') : row.label===row.route) continue;
    if(ask) missed++; else wrong++;
    errors.push({row,score,ask,offered});
  }
  return {asked,wrong,missed,ok:rows.length-wrong-missed,errors};
}

/** @typedef {{id:string,version:number,amount:number}} Bill */
/** @param {Bill} bill */
export function payment(bill) {
  let current = Object.freeze({...bill});
  /** @type {Readonly<Bill> | undefined} */
  let consent;
  let paid = 0;
  // Only the current transition is exposed. Recheck even stale captured actions.
  function actions() {
    if (paid) return [];
    return consent ? ['execute'] : ['confirm'];
  }
  /** @param {string} action @param {Readonly<Bill>} shown */
  function act(action,shown) {
    if(!actions().includes(action) || shown!==current) return false;
    if(action==='confirm') consent=current;
    else {
      if(!consent || consent.id!==current.id || consent.version!==current.version ||
          consent.amount!==current.amount) return false;
      paid=current.amount;
      consent=undefined;
    }
    return true;
  }
  return {
    get bill(){return current}, get paid(){return paid},
    actions,act,
    /** @param {number} amount */
    revise(amount) {
      if(paid || !Number.isSafeInteger(amount) || amount<1 || amount>99999) return false;
      if(amount!==current.amount){
        current=Object.freeze({...current,version:current.version+1,amount});
        consent=undefined;
      }
      return true;
    }
  };
}

/** Same settlement time for all four policies, each with an independent simulated charge.
 * @param {Recording} row @param {number} threshold */
export function trial(row,threshold){
  const decision=route(row,threshold);
  const bound=payment({id:'EL-204',version:1,amount:500});
  const original=bound.bill;
  let chosen=decision.ask?'':row.route;
  let confirmed=false, settled=false, final=false;
  /** @type {number[]} */
  const charges=[0,0,0,0];
  function next(){
    if(final) return 'done';
    if(!chosen) return 'choose';
    if(chosen!=='pay_bill') return 'read';
    if(!confirmed) return 'confirm';
    if(!settled) return 'execute';
    return 'renew';
  }
  return {
    original,decision,next,
    get actions(){return !final && chosen==='pay_bill'?bound.actions():[]},
    get bill(){return bound.bill}, get chosen(){return chosen},
    get charges(){return [...charges]},
    /** @param {string} choice */
    choose(choice){
      if(next()!=='choose'||!decision.offered.includes(choice))return false;
      chosen=choice;
      if(choice!=='pay_bill' && row.route==='pay_bill')charges[0]=original.amount;
      return true;
    },
    confirm(){
      if(next()!=='confirm'||!bound.act('confirm',original))return false;
      confirmed=true;
      return true;
    },
    /** @param {number} amount */
    execute(amount){
      if(next()!=='execute'||!bound.revise(amount))return false;
      // A and B queue payments without consent. C only remembers the yes/no flag.
      if(row.route==='pay_bill')charges[0]=amount;
      charges[1]=amount;
      if(confirmed)charges[2]=amount;
      bound.act('execute',original);
      charges[3]=bound.paid;
      settled=true;
      final=!!bound.paid;
      return true;
    },
    /** @param {boolean} accept */
    renew(accept){
      if(next()!=='renew')return false;
      if(accept){
        bound.act('confirm',bound.bill);
        bound.act('execute',bound.bill);
        charges[3]=bound.paid;
      }
      final=true;
      return true;
    }
  };
}
